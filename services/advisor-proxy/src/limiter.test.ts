import { describe, expect, it } from "vitest";
import { LimiterObject, type DurableStorageLike } from "./limiter-do.ts";
import { InMemoryLimiter, createKvLimiter, type KvLike, type LimiterBegin, type StoredReply } from "./limiter.ts";

const NOON = Date.UTC(2026, 11, 5, 12, 0, 0);
const begin = (overrides: Partial<LimiterBegin> = {}): LimiterBegin => ({
  clientKey: "client-a",
  idempotencyKey: crypto.randomUUID(),
  payloadHash: "hash-1",
  nowMs: NOON,
  ...overrides,
});
const reply: StoredReply = { status: 200, body: { ok: true, aiAvailable: true, requestId: "r", layers: [] } };

describe("limiter store", () => {
  it("is atomic under concurrent calls: exactly 5 of 20 simultaneous requests pass", async () => {
    const limiter = new InMemoryLimiter();
    const decisions = await Promise.all(Array.from({ length: 20 }, () => limiter.begin(begin())));
    expect(decisions.filter((d) => d.kind === "ok")).toHaveLength(5);
    expect(decisions.filter((d) => d.kind === "rate_limited")).toHaveLength(15);
  });

  it("keeps no snippet, image or address in storage", async () => {
    const limiter = new InMemoryLimiter();
    const input = begin();
    await limiter.begin(input);
    await limiter.complete({ idempotencyKey: input.idempotencyKey, payloadHash: input.payloadHash, reply, nowMs: NOON });
    const stored = JSON.stringify([...limiter.backend.map.entries()]);
    expect(stored).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    expect([...limiter.backend.map.keys()].every((k) => /^(g|c|i):/.test(k))).toBe(true);
  });

  it("resets per-visitor daily counters at midnight UTC", async () => {
    const limiter = new InMemoryLimiter();
    for (let i = 0; i < 30; i += 1) expect((await limiter.begin(begin({ nowMs: NOON + i * 61_000 }))).kind).toBe("ok");
    expect((await limiter.begin(begin({ nowMs: NOON + 31 * 61_000 }))).kind).toBe("rate_limited");
    expect((await limiter.begin(begin({ nowMs: Date.UTC(2026, 11, 6, 0, 0, 5) }))).kind).toBe("ok");
  });
});

/** A KV double with the same get/put shape as Workers KV. */
class FakeKv implements KvLike {
  readonly map = new Map<string, { value: string; ttl: number }>();
  async get(key: string): Promise<unknown> {
    const entry = this.map.get(key);
    return entry ? (JSON.parse(entry.value) as unknown) : null;
  }
  async put(key: string, value: string, options: { expirationTtl: number }): Promise<void> {
    this.map.set(key, { value, ttl: options.expirationTtl });
  }
}

describe("Workers KV fallback limiter", () => {
  it("caps all visitors at 8 model calls per UTC hour", async () => {
    const kv = new FakeKv();
    const limiter = createKvLimiter(kv, () => NOON);
    const results = [];
    for (let i = 0; i < 9; i += 1) results.push(await limiter.begin(begin({ clientKey: `visitor-${i}` })));
    expect(results.slice(0, 8).every((d) => d.kind === "ok")).toBe(true);
    expect(results[8]).toEqual({ kind: "rate_limited", retryAfterSeconds: 3600 });
    expect((await limiter.begin(begin({ clientKey: "late", nowMs: NOON + 3_600_000 }))).kind).toBe("ok");
  });

  it("never asks KV for a time to live under 60 seconds", async () => {
    const kv = new FakeKv();
    await createKvLimiter(kv, () => NOON).begin(begin());
    expect([...kv.map.values()].every((e) => e.ttl >= 60)).toBe(true);
  });
});

/** Durable Object storage double: get, put, delete, list and alarms. */
class FakeDurableStorage {
  readonly map = new Map<string, unknown>();
  alarm: number | null = null;
  async get(key: string): Promise<unknown> {
    return this.map.get(key);
  }
  async put(key: string, value: unknown): Promise<void> {
    this.map.set(key, structuredClone(value));
  }
  async delete(keys: string | string[]): Promise<boolean | number> {
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) this.map.delete(k);
    return list.length;
  }
  async list(): Promise<Map<string, unknown>> {
    return new Map(this.map);
  }
  async getAlarm(): Promise<number | null> {
    return this.alarm;
  }
  async setAlarm(time: number): Promise<void> {
    this.alarm = time;
  }
}

describe("Durable Object limiter", () => {
  const post = (object: LimiterObject, message: unknown) =>
    object.fetch(new Request("https://limiter.internal/", { method: "POST", body: JSON.stringify(message) }));

  it("answers begin and complete over fetch and schedules pruning", async () => {
    const storage = new FakeDurableStorage();
    const object = new LimiterObject({ storage: storage as unknown as DurableStorageLike });
    const input = begin();
    expect(await (await post(object, { op: "begin", input })).json()).toEqual({ kind: "ok" });
    await post(object, { op: "complete", input: { idempotencyKey: input.idempotencyKey, payloadHash: "hash-1", reply, nowMs: NOON } });
    expect(await (await post(object, { op: "begin", input })).json()).toEqual({ kind: "duplicate", reply });
    expect(await (await post(object, { op: "begin", input: { ...input, payloadHash: "other" } })).json()).toEqual({ kind: "conflict" });
    expect(storage.alarm).not.toBeNull();
  });

  it("prunes expired entries on its alarm", async () => {
    const storage = new FakeDurableStorage();
    storage.map.set("old", { v: 1, exp: 1 });
    storage.map.set("new", { v: 1, exp: Date.now() + 100_000 });
    await new LimiterObject({ storage: storage as unknown as DurableStorageLike }).alarm();
    expect([...storage.map.keys()]).toEqual(["new"]);
  });
});
