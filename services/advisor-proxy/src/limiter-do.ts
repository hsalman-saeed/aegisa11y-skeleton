/**
 * Primary limiter: one Durable Object instance holds every counter. A
 * Durable Object handles one event at a time and its storage calls do not
 * let other events interleave, so check-and-increment is atomic.
 */
import type { DurableObjectNamespace, DurableObjectState } from "@cloudflare/workers-types/index.ts";
import {
  DAILY_GLOBAL_POLICY,
  createLimiterCore,
  type KeyValueBackend,
  type LimiterBegin,
  type LimiterComplete,
  type LimiterDecision,
  type LimiterStore,
} from "./limiter.ts";

/** The subset of Durable Object storage used here. */
export type DurableStorageLike = Pick<
  DurableObjectState["storage"],
  "get" | "put" | "delete" | "list" | "getAlarm" | "setAlarm"
>;

const PRUNE_INTERVAL_MS = 3_600_000;

class DurableBackend implements KeyValueBackend {
  constructor(private readonly storage: DurableStorageLike) {}
  get(key: string): Promise<unknown> {
    return this.storage.get(key);
  }
  async put(key: string, value: unknown): Promise<void> {
    await this.storage.put(key, value);
    if ((await this.storage.getAlarm()) === null) await this.storage.setAlarm(Date.now() + PRUNE_INTERVAL_MS);
  }
}

type LimiterMessage = { op: "begin"; input: LimiterBegin } | { op: "complete"; input: LimiterComplete };

const json = (value: unknown, status = 200): Response =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

/** The Durable Object class bound as LIMITER in wrangler.toml. */
export class LimiterObject {
  private readonly core: LimiterStore;
  private readonly storage: DurableStorageLike;

  constructor(state: { storage: DurableStorageLike }) {
    this.storage = state.storage;
    this.core = createLimiterCore(new DurableBackend(state.storage), DAILY_GLOBAL_POLICY);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method !== "POST") return json({ error: "method" }, 405);
    let message: LimiterMessage;
    try {
      message = (await request.json()) as LimiterMessage;
    } catch {
      return json({ error: "body" }, 400);
    }
    if (message.op === "begin") return json(await this.core.begin(message.input));
    if (message.op === "complete") {
      await this.core.complete(message.input);
      return json({ done: true });
    }
    return json({ error: "op" }, 400);
  }

  /** Deletes expired entries so storage never grows without bound. */
  async alarm(): Promise<void> {
    const now = Date.now();
    const entries = await this.storage.list<{ exp?: unknown }>();
    const expired: string[] = [];
    for (const [key, value] of entries) {
      if (typeof value?.exp !== "number" || value.exp <= now) expired.push(key);
    }
    for (let i = 0; i < expired.length; i += 128) await this.storage.delete(expired.slice(i, i + 128));
    if (entries.size > expired.length) await this.storage.setAlarm(now + PRUNE_INTERVAL_MS);
  }
}

/** The proxy's side: forwards limiter calls to the single global instance. */
export class DurableObjectLimiter implements LimiterStore {
  constructor(private readonly namespace: Pick<DurableObjectNamespace, "idFromName" | "get">) {}

  private async call<T>(message: LimiterMessage): Promise<T> {
    const stub = this.namespace.get(this.namespace.idFromName("global"));
    const response = await stub.fetch("https://limiter.internal/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error("limiter unavailable");
    return (await response.json()) as T;
  }

  begin(input: LimiterBegin): Promise<LimiterDecision> {
    return this.call<LimiterDecision>({ op: "begin", input });
  }

  async complete(input: LimiterComplete): Promise<void> {
    await this.call<unknown>({ op: "complete", input });
  }
}
