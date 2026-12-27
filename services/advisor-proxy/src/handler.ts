/**
 * The advisor proxy request handler, independent of the hosting platform.
 * Check order: request shape and sizes, outage simulator, configuration
 * (guardrail, model and region lock), limits and idempotency, prompt with
 * escaped untrusted blocks, guarded model call with a timeout, then a
 * single strict-schema reply. Every reply has the same safe shape.
 */
import type { ModelClient, UpstreamDiagnostics } from "./bedrock.ts";
import type { ConfigResult } from "./config.ts";
import {
  REASON_HTTP_STATUS,
  allLayers,
  type AdviseRequest,
  type AdviseResponse,
  type CapabilityResponse,
  type LayerOutcome,
  type ProxyLayerStatus,
  type ReasonCode,
} from "./contract.ts";
import { MAX_IMAGE_BASE64_CHARS } from "./image.ts";
import type { LimiterDecision, LimiterStore, StoredReply } from "./limiter.ts";
import { MAX_SNIPPET_CHARS, MODEL_TIMEOUT_MS } from "./limits.ts";
import { SYSTEM_PROMPT, buildUserText } from "./prompt.ts";
import { parseModelReply } from "./reply.ts";
import { checkAdviseRequest } from "./request.ts";

/** One structured log line: reason, layer outcomes, timing and an opaque id. Nothing else. */
export interface LogEntry {
  requestId: string;
  route: "capability" | "advise" | "preflight" | "other";
  outcome: ReasonCode | "ok";
  status: number;
  layers: ProxyLayerStatus[];
  durationMs: number;
  /** Provider HTTP status (0 for a network error), only when the model call failed. */
  upstreamStatus?: number;
  /** Provider error type and short message, sanitised. Log only; never sent to the client. */
  upstreamError?: string;
  /** Why a model reply failed the strict schema: error kind and field paths only. Log only. */
  validationDetail?: string;
}

export interface HandlerDeps {
  config: ConfigResult;
  /** Allowed browser origin for CORS, or null for none. */
  workbenchOrigin: string | null;
  limiter: LimiterStore | null;
  model: ModelClient | null;
  now?: () => number;
  randomId?: () => string;
  sha256Hex?: (text: string) => Promise<string>;
  log?: (entry: LogEntry) => void;
  timeoutMs?: number;
}

/** Largest request body accepted, in characters: two snippets, one image and room for the JSON around them. */
export const MAX_BODY_CHARS = MAX_SNIPPET_CHARS * 2 * 6 + MAX_IMAGE_BASE64_CHARS + 8_192;

export const sha256HexWebCrypto = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

const defaultLog = (entry: LogEntry): void => {
  console.log(JSON.stringify(entry));
};

const layers = (one: ProxyLayerStatus, two: ProxyLayerStatus, three: ProxyLayerStatus, codes: [string, string, string]): LayerOutcome[] => [
  { layer: 1, status: one, code: codes[0] },
  { layer: 2, status: two, code: codes[1] },
  { layer: 3, status: three, code: codes[2] },
];

export const createHandler = (deps: HandlerDeps) => {
  const now = deps.now ?? Date.now;
  const randomId = deps.randomId ?? (() => crypto.randomUUID());
  const sha256Hex = deps.sha256Hex ?? sha256HexWebCrypto;
  const log = deps.log ?? defaultLog;
  const timeoutMs = deps.timeoutMs ?? MODEL_TIMEOUT_MS;

  const corsHeaders = (request: Request): Record<string, string> => {
    const origin = request.headers.get("Origin");
    if (deps.workbenchOrigin === null || origin !== deps.workbenchOrigin) return { Vary: "Origin" };
    return {
      "Access-Control-Allow-Origin": deps.workbenchOrigin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin",
    };
  };

  const send = (request: Request, status: number, body: unknown, extra: Record<string, string> = {}): Response =>
    new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: {
        ...(body === null ? {} : { "Content-Type": "application/json; charset=utf-8" }),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        ...corsHeaders(request),
        ...extra,
      },
    });

  const failure = (requestId: string, reason: ReasonCode, outcomes: LayerOutcome[], retryAfterSeconds?: number): StoredReply => ({
    status: REASON_HTTP_STATUS[reason],
    body: {
      ok: false,
      aiAvailable: false,
      reason,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      requestId,
      layers: outcomes,
    },
  });

  const capability = (requestId: string): CapabilityResponse =>
    deps.config.ok && deps.limiter && deps.model
      ? { aiAvailable: true, requestId }
      : { aiAvailable: false, reason: "not_configured", requestId };

  /** Runs one guarded model call and turns the outcome into a reply. Never throws. */
  const callModel = async (requestId: string, request: AdviseRequest, model: ModelClient, diag: UpstreamDiagnostics): Promise<StoredReply> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // The race makes the timeout hold even if a model client ignores the abort signal.
      const aborted = new Promise<never>((_, reject) => {
        controller.signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
      });
      const call = model.converse({
        system: SYSTEM_PROMPT,
        userText: buildUserText(request),
        image: request.image
          ? { format: request.image.mime === "image/png" ? "png" : "jpeg", base64: request.image.base64 }
          : undefined,
        signal: controller.signal,
      });
      call.catch(() => undefined); // a late rejection after a timeout is expected and ignored
      const result = await Promise.race([aborted, call]);
      if (controller.signal.aborted) {
        return failure(requestId, "timeout", layers("Failed", "Passed", "Not reached", ["timed_out", "ok", "not_reached"]));
      }
      if (result.kind === "guardrail_intervened") {
        return failure(requestId, "guardrail_blocked", layers("Blocked", "Passed", "Not reached", ["guardrail_intervened", "ok", "not_reached"]));
      }
      if (result.kind === "error") {
        if (result.upstreamStatus !== undefined) diag.upstreamStatus = result.upstreamStatus;
        if (result.upstreamError !== undefined) diag.upstreamError = result.upstreamError;
        return failure(requestId, "unavailable", layers("Failed", "Passed", "Not reached", ["service_error", "ok", "not_reached"]));
      }
      const parsed = parseModelReply(result.text, request);
      if (!parsed.ok) {
        if (parsed.detail !== undefined) diag.validationDetail = parsed.detail;
        return failure(requestId, "validation_failed", layers("Passed", "Passed", "Blocked", ["ok", "ok", parsed.code]));
      }
      const body: AdviseResponse = {
        ok: true,
        aiAvailable: true,
        requestId,
        layers: layers("Passed", "Passed", "Passed", ["ok", "ok", "ok"]),
        candidate: parsed.candidate,
      };
      return { status: 200, body };
    } catch {
      if (controller.signal.aborted) {
        diag.upstreamStatus = 0;
        diag.upstreamError = "timeout";
        return failure(requestId, "timeout", layers("Failed", "Passed", "Not reached", ["timed_out", "ok", "not_reached"]));
      }
      diag.upstreamStatus = 0;
      diag.upstreamError = "model client error";
      return failure(requestId, "unavailable", layers("Failed", "Passed", "Not reached", ["service_error", "ok", "not_reached"]));
    } finally {
      clearTimeout(timer);
    }
  };

  const advise = async (request: Request, requestId: string, clientIp: string, diag: UpstreamDiagnostics): Promise<StoredReply> => {
    const rejected = (code: string): StoredReply =>
      failure(requestId, "input_rejected", layers("Not reached", "Blocked", "Not reached", ["not_reached", code, "not_reached"]));

    const type = request.headers.get("Content-Type") ?? "";
    if (!/^application\/json\b/i.test(type)) return rejected("content_type");
    const declared = Number(request.headers.get("Content-Length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_CHARS * 4) return rejected("too_large");
    let text: string;
    try {
      text = await request.text();
    } catch {
      return rejected("unreadable");
    }
    if (text.length > MAX_BODY_CHARS) return rejected("too_large");
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return rejected("bad_json");
    }
    const checked = checkAdviseRequest(body);
    if (!checked.ok) return rejected(checked.code);
    const input = checked.request;

    // The outage simulator never calls the model and never counts against any limit.
    if (input.simulate === true) {
      return failure(requestId, "simulated_unavailable", allLayers("Skipped (simulated)", "simulated"));
    }

    if (!deps.config.ok || !deps.limiter || !deps.model) {
      return failure(requestId, "not_configured", allLayers("Not reached", "not_reached"));
    }
    const { config, limiter, model } = { config: deps.config.config, limiter: deps.limiter, model: deps.model };

    const nowMs = now();
    let clientKey: string;
    let payloadHash: string;
    try {
      const day = new Date(nowMs).toISOString().slice(0, 10);
      clientKey = await sha256Hex(`${config.clientKeySalt}:${day}:${clientIp}`);
      payloadHash = await sha256Hex(JSON.stringify([input.finding, input.tsx, input.css ?? null, input.image ?? null]));
    } catch {
      return failure(requestId, "unavailable", allLayers("Not reached", "not_reached"));
    }

    let decision: LimiterDecision;
    try {
      decision = await limiter.begin({ clientKey, idempotencyKey: input.idempotencyKey, payloadHash, nowMs });
    } catch {
      return failure(requestId, "unavailable", allLayers("Not reached", "not_reached"));
    }
    switch (decision.kind) {
      case "duplicate":
        return { status: decision.reply.status, body: { ...decision.reply.body, requestId } };
      case "conflict":
        return rejected("idempotency_conflict");
      case "in_progress":
        return failure(
          requestId,
          "rate_limited",
          layers("Not reached", "Blocked", "Not reached", ["not_reached", "duplicate_in_progress", "not_reached"]),
          decision.retryAfterSeconds,
        );
      case "rate_limited":
        return failure(
          requestId,
          "rate_limited",
          layers("Not reached", "Blocked", "Not reached", ["not_reached", "request_limit", "not_reached"]),
          decision.retryAfterSeconds,
        );
      case "daily_cap_reached":
        return failure(requestId, "daily_cap_reached", layers("Not reached", "Blocked", "Not reached", ["not_reached", "daily_limit", "not_reached"]));
      case "ok":
        break;
    }

    const reply = await callModel(requestId, input, model, diag);
    try {
      await limiter.complete({ idempotencyKey: input.idempotencyKey, payloadHash, reply, nowMs: now() });
    } catch {
      // The reply is still returned; only a later replay of this key is affected.
    }
    return reply;
  };

  return async (request: Request, clientIp: string): Promise<Response> => {
    const started = now();
    const requestId = randomId();
    const url = new URL(request.url);
    const finish = (route: LogEntry["route"], reply: StoredReply, diag: UpstreamDiagnostics = {}): Response => {
      const body = reply.body;
      log({
        requestId,
        route,
        outcome: body.reason ?? "ok",
        status: reply.status,
        layers: body.layers.map((l) => l.status),
        durationMs: Math.max(0, now() - started),
        ...(diag.upstreamStatus !== undefined ? { upstreamStatus: diag.upstreamStatus } : {}),
        ...(diag.upstreamError !== undefined ? { upstreamError: diag.upstreamError } : {}),
        ...(diag.validationDetail !== undefined ? { validationDetail: diag.validationDetail } : {}),
      });
      const retry = body.retryAfterSeconds !== undefined ? { "Retry-After": String(body.retryAfterSeconds) } : {};
      return send(request, reply.status, body, retry);
    };

    if (request.method === "OPTIONS") {
      const allowed = deps.workbenchOrigin !== null && request.headers.get("Origin") === deps.workbenchOrigin;
      log({ requestId, route: "preflight", outcome: "ok", status: allowed ? 204 : 403, layers: [], durationMs: 0 });
      return send(request, allowed ? 204 : 403, null);
    }

    if (url.pathname === "/v1/capability" && request.method === "GET") {
      const body = capability(requestId);
      log({ requestId, route: "capability", outcome: body.reason ?? "ok", status: 200, layers: [], durationMs: Math.max(0, now() - started) });
      return send(request, 200, body);
    }

    if (url.pathname === "/v1/advise" && request.method === "POST") {
      const diag: UpstreamDiagnostics = {};
      const reply = await advise(request, requestId, clientIp, diag);
      return finish("advise", reply, diag);
    }

    const known = url.pathname === "/v1/capability" || url.pathname === "/v1/advise";
    const status = known ? 405 : 404;
    log({ requestId, route: "other", outcome: "ok", status, layers: [], durationMs: 0 });
    return send(request, status, { ok: false, requestId }, known ? { Allow: url.pathname === "/v1/advise" ? "POST, OPTIONS" : "GET, OPTIONS" } : {});
  };
};
