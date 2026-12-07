/**
 * Limits and idempotency behind one store interface. The decision logic
 * lives in one place and runs over a small key-value backend:
 *  - the Durable Object backend (atomic, primary),
 *  - the Workers KV backend (fallback; counters are eventually consistent,
 *    so the global cap is enforced per UTC hour as a safety margin),
 *  - an in-memory backend for tests and local runs.
 * Stored values hold counters, timestamps, payload hashes and replies only,
 * never snippets, images or addresses.
 */
import type { AdviseResponse } from "./contract.ts";
import {
  CLIENT_KEY_TTL_SECONDS,
  GLOBAL_PER_DAY,
  GLOBAL_PER_HOUR_FALLBACK,
  IDEMPOTENCY_TTL_SECONDS,
  MINUTE_MS,
  MODEL_TIMEOUT_MS,
  PER_CLIENT_PER_DAY,
  PER_CLIENT_PER_MINUTE,
} from "./limits.ts";

export interface StoredReply {
  status: number;
  body: AdviseResponse;
}

export interface LimiterBegin {
  /** SHA-256 of the daily salt and the caller's address. */
  clientKey: string;
  idempotencyKey: string;
  payloadHash: string;
  nowMs: number;
}

export interface LimiterComplete {
  idempotencyKey: string;
  payloadHash: string;
  reply: StoredReply;
  nowMs: number;
}

export type LimiterDecision =
  | { kind: "ok" }
  | { kind: "rate_limited"; retryAfterSeconds: number }
  | { kind: "daily_cap_reached" }
  | { kind: "duplicate"; reply: StoredReply }
  | { kind: "in_progress"; retryAfterSeconds: number }
  | { kind: "conflict" };

/** The limiter contract the proxy depends on. */
export interface LimiterStore {
  begin(input: LimiterBegin): Promise<LimiterDecision>;
  complete(input: LimiterComplete): Promise<void>;
}

/** Minimal key-value storage. `expiresAtMs` is when the value may be forgotten. */
export interface KeyValueBackend {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown, expiresAtMs: number): Promise<void>;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export const utcDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const nextUtcMidnight = (ms: number): number => Math.floor(ms / DAY_MS) * DAY_MS + DAY_MS;
const nextUtcHour = (ms: number): number => Math.floor(ms / HOUR_MS) * HOUR_MS + HOUR_MS;
const secondsUntil = (targetMs: number, nowMs: number): number => Math.max(1, Math.ceil((targetMs - nowMs) / 1000));

interface Wrapped<T> {
  v: T;
  exp: number;
}

interface IdempotencyEntry {
  payloadHash: string;
  createdAt: number;
  reply: StoredReply | null;
}

/** How the shared cap is counted. */
export interface GlobalPolicy {
  key(nowMs: number): string;
  limit: number;
  expiresAt(nowMs: number): number;
  whenFull(nowMs: number): LimiterDecision;
}

export const DAILY_GLOBAL_POLICY: GlobalPolicy = {
  key: (now) => `g:d:${utcDate(now)}`,
  limit: GLOBAL_PER_DAY,
  expiresAt: (now) => nextUtcMidnight(now) + HOUR_MS,
  whenFull: () => ({ kind: "daily_cap_reached" }),
};

/** Fallback for a store without atomic counters: a smaller cap per UTC hour. */
export const HOURLY_GLOBAL_POLICY: GlobalPolicy = {
  key: (now) => `g:h:${new Date(now).toISOString().slice(0, 13)}`,
  limit: GLOBAL_PER_HOUR_FALLBACK,
  expiresAt: (now) => nextUtcHour(now) + HOUR_MS,
  whenFull: (now) => ({ kind: "rate_limited", retryAfterSeconds: secondsUntil(nextUtcHour(now), now) }),
};

const isWrapped = (value: unknown): value is Wrapped<unknown> =>
  typeof value === "object" && value !== null && "exp" in value && typeof (value as { exp: unknown }).exp === "number";

/** The single implementation of the limit and idempotency rules. */
export const createLimiterCore = (backend: KeyValueBackend, policy: GlobalPolicy): LimiterStore => {
  const read = async <T>(key: string, nowMs: number): Promise<T | undefined> => {
    const raw = await backend.get(key);
    if (!isWrapped(raw) || raw.exp <= nowMs) return undefined;
    return raw.v as T;
  };
  const write = async <T>(key: string, value: T, expiresAtMs: number): Promise<void> => {
    const wrapped: Wrapped<T> = { v: value, exp: expiresAtMs };
    await backend.put(key, wrapped, expiresAtMs);
  };

  return {
    async begin({ clientKey, idempotencyKey, payloadHash, nowMs }) {
      const idemKey = `i:${idempotencyKey}`;
      const existing = await read<IdempotencyEntry>(idemKey, nowMs);
      if (existing) {
        if (existing.payloadHash !== payloadHash) return { kind: "conflict" };
        if (existing.reply) return { kind: "duplicate", reply: existing.reply };
        return { kind: "in_progress", retryAfterSeconds: secondsUntil(existing.createdAt + MODEL_TIMEOUT_MS + 5_000, nowMs) };
      }

      const globalKey = policy.key(nowMs);
      const globalCount = (await read<number>(globalKey, nowMs)) ?? 0;
      if (globalCount >= policy.limit) return policy.whenFull(nowMs);

      const dayKey = `c:${clientKey}:d:${utcDate(nowMs)}`;
      const dayCount = (await read<number>(dayKey, nowMs)) ?? 0;
      if (dayCount >= PER_CLIENT_PER_DAY) {
        return { kind: "rate_limited", retryAfterSeconds: secondsUntil(nextUtcMidnight(nowMs), nowMs) };
      }

      const minuteKey = `c:${clientKey}:m`;
      const recent = ((await read<number[]>(minuteKey, nowMs)) ?? []).filter((t) => t > nowMs - MINUTE_MS).sort((a, b) => a - b);
      if (recent.length >= PER_CLIENT_PER_MINUTE) {
        const oldest = recent[recent.length - PER_CLIENT_PER_MINUTE] ?? nowMs;
        return { kind: "rate_limited", retryAfterSeconds: secondsUntil(oldest + MINUTE_MS, nowMs) };
      }

      const clientExpiry = Math.min(nextUtcMidnight(nowMs), nowMs + CLIENT_KEY_TTL_SECONDS * 1000);
      await write(globalKey, globalCount + 1, policy.expiresAt(nowMs));
      await write(dayKey, dayCount + 1, clientExpiry);
      await write(minuteKey, [...recent, nowMs], nowMs + MINUTE_MS);
      const entry: IdempotencyEntry = { payloadHash, createdAt: nowMs, reply: null };
      await write(idemKey, entry, nowMs + IDEMPOTENCY_TTL_SECONDS * 1000);
      return { kind: "ok" };
    },

    async complete({ idempotencyKey, payloadHash, reply, nowMs }) {
      const idemKey = `i:${idempotencyKey}`;
      const existing = await read<IdempotencyEntry>(idemKey, nowMs);
      if (existing && existing.payloadHash !== payloadHash) return;
      const createdAt = existing?.createdAt ?? nowMs;
      const entry: IdempotencyEntry = { payloadHash, createdAt, reply };
      await write(idemKey, entry, createdAt + IDEMPOTENCY_TTL_SECONDS * 1000);
    },
  };
};

/** Map-backed storage for tests and local runs. */
export class MemoryBackend implements KeyValueBackend {
  readonly map = new Map<string, unknown>();
  async get(key: string): Promise<unknown> {
    return this.map.get(key);
  }
  async put(key: string, value: unknown): Promise<void> {
    this.map.set(key, structuredClone(value));
  }
}

/**
 * In-memory limiter. Calls are queued one at a time, so it is atomic in a
 * single process, like the Durable Object.
 */
export class InMemoryLimiter implements LimiterStore {
  readonly backend = new MemoryBackend();
  private readonly core: LimiterStore;
  private queue: Promise<unknown> = Promise.resolve();
  constructor(policy: GlobalPolicy = DAILY_GLOBAL_POLICY) {
    this.core = createLimiterCore(this.backend, policy);
  }
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }
  begin(input: LimiterBegin): Promise<LimiterDecision> {
    return this.serial(() => this.core.begin(input));
  }
  complete(input: LimiterComplete): Promise<void> {
    return this.serial(() => this.core.complete(input));
  }
}

/** The part of the Workers KV API the fallback limiter uses. */
export interface KvLike {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

/** Workers KV has a 60-second minimum time to live. */
const KV_MIN_TTL_SECONDS = 60;

export class KvBackend implements KeyValueBackend {
  constructor(
    private readonly kv: KvLike,
    private readonly now: () => number,
  ) {}
  get(key: string): Promise<unknown> {
    return this.kv.get(key, "json");
  }
  put(key: string, value: unknown, expiresAtMs: number): Promise<void> {
    const ttl = Math.max(KV_MIN_TTL_SECONDS, Math.ceil((expiresAtMs - this.now()) / 1000));
    return this.kv.put(key, JSON.stringify(value), { expirationTtl: ttl });
  }
}

/**
 * Fallback limiter on Workers KV. KV is eventually consistent, so two
 * near-simultaneous requests can both pass; the global cap is therefore
 * counted per UTC hour (8 per hour, at most 192 per day).
 */
export const createKvLimiter = (kv: KvLike, now: () => number = Date.now): LimiterStore =>
  createLimiterCore(new KvBackend(kv, now), HOURLY_GLOBAL_POLICY);
