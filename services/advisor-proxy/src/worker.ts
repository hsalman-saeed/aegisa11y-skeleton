/**
 * Cloudflare Worker entry. Settings and credentials come only from the
 * host's variables and secrets; nothing is read from this repository.
 * The limiter is the Durable Object when bound, otherwise the KV
 * fallback, otherwise none (and the advisor reports "not configured").
 */
import type { DurableObjectNamespace, KVNamespace } from "@cloudflare/workers-types/index.ts";
import { createBedrockClient } from "./bedrock.ts";
import { resolveConfig, resolveWorkbenchOrigin, type ProxyEnvStrings } from "./config.ts";
import { createHandler } from "./handler.ts";
import { DurableObjectLimiter } from "./limiter-do.ts";
import { createKvLimiter, type KvLike, type LimiterStore } from "./limiter.ts";

export { LimiterObject } from "./limiter-do.ts";

export interface Env extends ProxyEnvStrings {
  LIMITER?: DurableObjectNamespace;
  LIMITER_KV?: KVNamespace;
}

const pickLimiter = (env: Env): LimiterStore | null => {
  if (env.LIMITER) return new DurableObjectLimiter(env.LIMITER);
  if (env.LIMITER_KV) return createKvLimiter(env.LIMITER_KV as unknown as KvLike);
  return null;
};

export const buildHandler = (env: Env) => {
  const config = resolveConfig(env);
  return createHandler({
    config,
    workbenchOrigin: resolveWorkbenchOrigin(env.WORKBENCH_ORIGIN),
    limiter: pickLimiter(env),
    model: config.ok ? createBedrockClient(config.config, (request, init) => fetch(request, init)) : null,
  });
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const clientIp = request.headers.get("CF-Connecting-IP") ?? "unknown";
    return buildHandler(env)(request, clientIp);
  },
};
