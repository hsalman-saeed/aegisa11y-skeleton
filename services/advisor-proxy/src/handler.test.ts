import { describe, expect, it, vi } from "vitest";
import type { ModelClient, ModelResult } from "./bedrock.ts";
import { REASON_CODES, type AdviseResponse, type ReasonCode } from "./contract.ts";
import { resolveConfig } from "./config.ts";
import { MAX_IMAGE_BYTES, MAX_SNIPPET_CHARS } from "./limits.ts";
import {
  CLIENT_IP,
  ORIGIN,
  SNIPPET,
  TEST_ENV,
  VALID_CANDIDATE,
  adviseBody,
  adviseRequest,
  harness,
  outputModel,
  uuid,
} from "./test-helpers.ts";

const read = async (response: Response): Promise<AdviseResponse> => (await response.json()) as AdviseResponse;
const statuses = (body: AdviseResponse): string[] => body.layers.map((l) => `${l.layer}:${l.status}`);

const PNG_BASE64 = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13));

describe("advisor proxy: reason codes and layer outcomes", () => {
  const seen = new Set<ReasonCode>();
  const expectReason = (body: AdviseResponse, reason: ReasonCode): void => {
    expect(body.ok).toBe(false);
    expect(body.aiAvailable).toBe(false);
    expect(body.reason).toBe(reason);
    expect(body.candidate).toBeUndefined();
    seen.add(reason);
  };

  it("returns an UNVERIFIED candidate when every proxy layer passes", async () => {
    const h = harness();
    const response = await h.handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(200);
    const body = await read(response);
    expect(body.ok).toBe(true);
    expect(body.candidate?.status).toBe("UNVERIFIED");
    expect(statuses(body)).toEqual(["1:Passed", "2:Passed", "3:Passed"]);
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("not_configured: a missing guardrail id fails closed with zero model calls", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model, config: resolveConfig({ ...TEST_ENV, BEDROCK_GUARDRAIL_ID: undefined }) });
    const response = await h.handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(503);
    const body = await read(response);
    expectReason(body, "not_configured");
    expect(statuses(body)).toEqual(["1:Not reached", "2:Not reached", "3:Not reached"]);
    expect(converse).not.toHaveBeenCalled();
  });

  it("not_configured: a missing guardrail version also fails closed", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model, config: resolveConfig({ ...TEST_ENV, BEDROCK_GUARDRAIL_VERSION: "" }) });
    expectReason(await read(await h.handle(adviseRequest(adviseBody()))), "not_configured");
    expect(converse).not.toHaveBeenCalled();
  });

  it("not_configured: any model or region outside the lock never reaches the model", async () => {
    const locked = [
      { BEDROCK_MODEL_ID: "global.amazon.nova-pro-v1:0" },
      { BEDROCK_MODEL_ID: "eu.amazon.nova-pro-v1:0" },
      { BEDROCK_MODEL_ID: "amazon.nova-lite-v1:0" },
      { BEDROCK_MODEL_ID: "anthropic.claude-v2" },
      { AWS_REGION: "us-west-2" },
      { AWS_REGION: "eu-west-1", BEDROCK_MODEL_ID: "us.amazon.nova-pro-v1:0" },
    ];
    for (const change of locked) {
      const { model, converse } = outputModel();
      const h = harness({ model, config: resolveConfig({ ...TEST_ENV, ...change }) });
      const response = await h.handle(adviseRequest(adviseBody()));
      expectReason(await read(response), "not_configured");
      expect(converse).not.toHaveBeenCalled();
    }
    const usProfile = harness({ config: resolveConfig({ ...TEST_ENV, BEDROCK_MODEL_ID: "us.amazon.nova-pro-v1:0" }) });
    expect((await read(await usProfile.handle(adviseRequest(adviseBody())))).ok).toBe(true);
  });

  it("unavailable: a limiter failure or a provider error gives a safe reply", async () => {
    const broken = harness({
      limiter: { begin: () => Promise.reject(new Error("store down")), complete: () => Promise.resolve() },
    });
    const a = await broken.handle(adviseRequest(adviseBody()));
    expect(a.status).toBe(503);
    expectReason(await read(a), "unavailable");

    const failing: ModelClient = { converse: async (): Promise<ModelResult> => ({ kind: "error" }) };
    const b = await harness({ model: failing }).handle(adviseRequest(adviseBody()));
    const body = await read(b);
    expectReason(body, "unavailable");
    expect(statuses(body)).toEqual(["1:Failed", "2:Passed", "3:Not reached"]);
  });

  it("rate_limited: the sixth request in a minute is blocked at layer 2 with a retry time", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    for (let i = 0; i < 5; i += 1) {
      expect((await h.handle(adviseRequest(adviseBody()))).status).toBe(200);
      h.clock.now += 1_000;
    }
    const response = await h.handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(429);
    const body = await read(response);
    expectReason(body, "rate_limited");
    expect(body.retryAfterSeconds).toBe(55);
    expect(response.headers.get("Retry-After")).toBe("55");
    expect(statuses(body)).toEqual(["1:Not reached", "2:Blocked", "3:Not reached"]);
    expect(converse).toHaveBeenCalledTimes(5);
    // Another visitor is not affected.
    expect((await h.handle(adviseRequest(adviseBody()), "203.0.113.9")).status).toBe(200);
  });

  it("rate_limited: a visitor gets at most 30 requests per UTC day", async () => {
    const h = harness();
    for (let i = 0; i < 30; i += 1) {
      expect((await h.handle(adviseRequest(adviseBody()))).status).toBe(200);
      h.clock.now += 61_000;
    }
    const response = await h.handle(adviseRequest(adviseBody()));
    const body = await read(response);
    expectReason(body, "rate_limited");
    const untilMidnight = Math.ceil((Date.UTC(2026, 11, 6) - h.clock.now) / 1000);
    expect(body.retryAfterSeconds).toBe(untilMidnight);
  });

  it("daily_cap_reached: the 201st model call of the UTC day is refused for everyone", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    for (let i = 0; i < 200; i += 1) {
      const ip = `10.0.${Math.floor(i / 4)}.${i % 4}`;
      expect((await h.handle(adviseRequest(adviseBody()), ip)).status).toBe(200);
    }
    const response = await h.handle(adviseRequest(adviseBody()), "192.0.2.200");
    expect(response.status).toBe(429);
    const body = await read(response);
    expectReason(body, "daily_cap_reached");
    expect(statuses(body)).toEqual(["1:Not reached", "2:Blocked", "3:Not reached"]);
    expect(converse).toHaveBeenCalledTimes(200);
    h.clock.now = Date.UTC(2026, 11, 6, 0, 0, 1);
    expect((await h.handle(adviseRequest(adviseBody()), "192.0.2.200")).status).toBe(200);
  });

  it("timeout: a model call that does not finish in time is aborted", async () => {
    let signal: AbortSignal | undefined;
    const hanging: ModelClient = {
      converse: (input) => {
        signal = input.signal;
        return new Promise<ModelResult>(() => undefined);
      },
    };
    // A short timeout stands in for the 30-second production value.
    const h = harness({ model: hanging, timeoutMs: 40 });
    const response = await h.handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(504);
    const body = await read(response);
    expectReason(body, "timeout");
    expect(signal?.aborted).toBe(true);
    expect(statuses(body)).toEqual(["1:Failed", "2:Passed", "3:Not reached"]);
  });

  it("uses a 30-second model timeout by default", async () => {
    const { MODEL_TIMEOUT_MS } = await import("./limits.ts");
    expect(MODEL_TIMEOUT_MS).toBe(30_000);
  });

  it("guardrail_blocked: a guardrail intervention is reported at layer 1 and shows nothing", async () => {
    const blocked: ModelClient = { converse: async (): Promise<ModelResult> => ({ kind: "guardrail_intervened" }) };
    const response = await harness({ model: blocked }).handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(200);
    const body = await read(response);
    expectReason(body, "guardrail_blocked");
    expect(statuses(body)).toEqual(["1:Blocked", "2:Passed", "3:Not reached"]);
  });

  it("validation_failed: a reply with an unknown key is discarded at layer 3", async () => {
    const { model } = outputModel({ ...VALID_CANDIDATE, confidence: 0.92 });
    const response = await harness({ model }).handle(adviseRequest(adviseBody()));
    expect(response.status).toBe(502);
    const body = await read(response);
    expectReason(body, "validation_failed");
    expect(statuses(body)).toEqual(["1:Passed", "2:Passed", "3:Blocked"]);
    expect(body.layers[2]?.code).toBe("schema_mismatch");
  });

  it("validation_failed: prose, two objects or a patch that does not apply are all discarded", async () => {
    const replies = [
      "I cannot help with that.",
      `${JSON.stringify(VALID_CANDIDATE)}\n${JSON.stringify(VALID_CANDIDATE)}`,
      JSON.stringify({ ...VALID_CANDIDATE, patch: [{ file: "tsx", find: "not in the snippet", replace: "x" }] }),
      JSON.stringify({ ...VALID_CANDIDATE, wcagCriteria: ["9.9.9"] }),
    ];
    for (const reply of replies) {
      const { model } = outputModel(reply);
      expectReason(await read(await harness({ model }).handle(adviseRequest(adviseBody()))), "validation_failed");
    }
  });

  it("input_rejected: bad shape, unknown keys, client limits, oversize text, bad images and secrets", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    const akid = ["AK", "IA"].join("") + "ABCDEFGHIJKLMNOP";
    const bodies: unknown[] = [
      "{not json",
      adviseBody({ maxTokens: 999_999 }),
      adviseBody({ idempotencyKey: "not-a-uuid" }),
      adviseBody({ tsx: "x".repeat(MAX_SNIPPET_CHARS + 1) }),
      adviseBody({ css: "a{}".repeat(MAX_SNIPPET_CHARS) }),
      adviseBody({ image: { mime: "image/gif", base64: PNG_BASE64 } }),
      adviseBody({ image: { mime: "image/jpeg", base64: PNG_BASE64 } }),
      adviseBody({ image: { mime: "image/png", base64: btoa("not an image at all") } }),
      adviseBody({ image: { mime: "image/png", base64: "A".repeat(Math.ceil((MAX_IMAGE_BYTES + 3) / 3) * 4) } }),
      adviseBody({ tsx: `const key = "${akid}";\nexport const A = () => <p>{key}</p>;` }),
      adviseBody({ finding: { rule: "raw-form-control", message: "ok", extra: true } }),
    ];
    for (const body of bodies) {
      const response = await h.handle(adviseRequest(body));
      expect(response.status).toBe(400);
      const parsed = await read(response);
      expectReason(parsed, "input_rejected");
      expect(statuses(parsed)).toEqual(["1:Not reached", "2:Blocked", "3:Not reached"]);
    }
    const wrongType = await h.handle(adviseRequest(adviseBody(), { "Content-Type": "text/plain" }));
    expect(wrongType.status).toBe(400);
    expect(converse).not.toHaveBeenCalled();
  });

  it("accepts a valid PNG image and passes it to the model", async () => {
    const { model, converse } = outputModel();
    const response = await harness({ model }).handle(adviseRequest(adviseBody({ image: { mime: "image/png", base64: PNG_BASE64 } })));
    expect(response.status).toBe(200);
    expect(converse.mock.calls[0]).toBeDefined();
  });

  it("simulated_unavailable: the outage simulator skips layers 1 to 3 and never counts", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    for (let i = 0; i < 40; i += 1) {
      const response = await h.handle(adviseRequest(adviseBody({ simulate: true })));
      expect(response.status).toBe(503);
      const body = await read(response);
      expectReason(body, "simulated_unavailable");
      expect(statuses(body)).toEqual(["1:Skipped (simulated)", "2:Skipped (simulated)", "3:Skipped (simulated)"]);
    }
    expect(converse).not.toHaveBeenCalled();
    expect(h.limiter.backend.map.size).toBe(0);
    // The simulator works even when the advisor is not configured.
    const unconfigured = harness({ config: resolveConfig({}) });
    expectReason(await read(await unconfigured.handle(adviseRequest(adviseBody({ simulate: true })))), "simulated_unavailable");
  });

  it("covers all nine reason codes", () => {
    expect([...seen].sort()).toEqual([...REASON_CODES].sort());
  });
});

describe("advisor proxy: idempotency", () => {
  it("replays the stored reply for the same key and payload without a new model call or count", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    const body = adviseBody();
    const first = await read(await h.handle(adviseRequest(body)));
    for (let i = 0; i < 10; i += 1) {
      const again = await h.handle(adviseRequest(body));
      expect(again.status).toBe(200);
      const replay = await read(again);
      expect({ ...replay, requestId: "x" }).toEqual({ ...first, requestId: "x" });
    }
    expect(converse).toHaveBeenCalledTimes(1);
    // Replays did not use up the per-minute limit.
    for (let i = 0; i < 4; i += 1) expect((await h.handle(adviseRequest(adviseBody()))).status).toBe(200);
  });

  it("rejects the same key with a different payload", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    const key = uuid();
    await h.handle(adviseRequest(adviseBody({ idempotencyKey: key })));
    const response = await h.handle(adviseRequest(adviseBody({ idempotencyKey: key, tsx: `${SNIPPET}\n` })));
    expect(response.status).toBe(400);
    const body = await read(response);
    expect(body.reason).toBe("input_rejected");
    expect(body.layers[1]?.code).toBe("idempotency_conflict");
    expect(converse).toHaveBeenCalledTimes(1);
  });

  it("forgets a key after ten minutes", async () => {
    const { model, converse } = outputModel();
    const h = harness({ model });
    const body = adviseBody();
    await h.handle(adviseRequest(body));
    h.clock.now += 600_001;
    await h.handle(adviseRequest(body));
    expect(converse).toHaveBeenCalledTimes(2);
  });

  it("asks a caller to wait while the first request with the same key is still running", async () => {
    let release: (value: ModelResult) => void = () => undefined;
    let started = false;
    const slow: ModelClient = {
      converse: () =>
        new Promise<ModelResult>((resolve) => {
          started = true;
          release = resolve;
        }),
    };
    const h = harness({ model: slow });
    const body = adviseBody();
    const first = h.handle(adviseRequest(body));
    while (!started) await new Promise((r) => setTimeout(r, 1));
    const second = await read(await h.handle(adviseRequest(body)));
    expect(second.reason).toBe("rate_limited");
    expect(second.retryAfterSeconds).toBeGreaterThan(0);
    release({ kind: "output", text: JSON.stringify(VALID_CANDIDATE) });
    expect((await first).status).toBe(200);
  });
});

describe("advisor proxy: capability, routing and CORS", () => {
  it("reports capability honestly", async () => {
    const ok = await harness().handle(new Request("https://proxy.test/v1/capability", { headers: { Origin: ORIGIN } }));
    expect(await ok.json()).toMatchObject({ aiAvailable: true });
    const off = await harness({ config: resolveConfig({ ...TEST_ENV, BEDROCK_GUARDRAIL_ID: "REPLACE_WITH_GUARDRAIL_ID" }) }).handle(
      new Request("https://proxy.test/v1/capability"),
    );
    expect(await off.json()).toMatchObject({ aiAvailable: false, reason: "not_configured" });
    const noStore = await harness({ limiter: null }).handle(new Request("https://proxy.test/v1/capability"));
    expect(await noStore.json()).toMatchObject({ aiAvailable: false, reason: "not_configured" });
  });

  it("allows CORS only for the Workbench origin", async () => {
    const h = harness();
    const good = await h.handle(new Request("https://proxy.test/v1/advise", { method: "OPTIONS", headers: { Origin: ORIGIN } }));
    expect(good.status).toBe(204);
    expect(good.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
    const bad = await h.handle(new Request("https://proxy.test/v1/advise", { method: "OPTIONS", headers: { Origin: "https://evil.invalid" } }));
    expect(bad.status).toBe(403);
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const cross = await h.handle(adviseRequest(adviseBody(), { Origin: "https://evil.invalid" }));
    expect(cross.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(cross.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers unknown routes and wrong methods without detail", async () => {
    const h = harness();
    const missing = await h.handle(new Request("https://proxy.test/admin"));
    expect(missing.status).toBe(404);
    expect(Object.keys((await missing.json()) as object).sort()).toEqual(["ok", "requestId"]);
    const wrong = await h.handle(new Request("https://proxy.test/v1/advise"));
    expect(wrong.status).toBe(405);
  });
});

describe("advisor proxy: privacy-safe logs and replies", () => {
  it("logs only the reason, layer outcomes, status, timing and an opaque id", async () => {
    const secretish = "UNIQUE_SNIPPET_MARKER_4410";
    const providerFailure: ModelClient = {
      converse: async () => {
        throw new Error("AccessDenied arn:aws:bedrock:us-east-1:123456789012:guardrail/abc account 123456789012");
      },
    };
    const h = harness({ model: providerFailure });
    const response = await h.handle(adviseRequest(adviseBody({ tsx: `export const A = () => <p>${secretish}</p>;` })));
    const text = await response.text();
    for (const leaked of ["arn:aws", "123456789012", "AccessDenied", secretish, CLIENT_IP, "test-salt-value", "testguardrail01"]) {
      expect(text).not.toContain(leaked);
      expect(JSON.stringify(h.logs)).not.toContain(leaked);
    }
    for (const entry of h.logs) {
      const allowed = ["durationMs", "layers", "outcome", "requestId", "route", "status", "upstreamError", "upstreamStatus"];
      expect(Object.keys(entry).every((k) => allowed.includes(k))).toBe(true);
    }
    expect(h.logs.at(-1)).toMatchObject({ outcome: "unavailable", upstreamStatus: 0, upstreamError: "model client error" });
  });

  it("logs the provider status and a sanitised error, but returns only the safe shape", async () => {
    const forbidden: ModelClient = {
      converse: async (): Promise<ModelResult> => ({ kind: "error", upstreamStatus: 403, upstreamError: "AccessDeniedException: not authorized" }),
    };
    const h = harness({ model: forbidden });
    const response = await h.handle(adviseRequest(adviseBody()));
    const text = await response.text();
    expect(text).not.toContain("AccessDenied");
    expect(text).not.toContain("403");
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual(["aiAvailable", "layers", "ok", "reason", "requestId"]);
    expect(h.logs.at(-1)).toMatchObject({ route: "advise", outcome: "unavailable", upstreamStatus: 403, upstreamError: "AccessDeniedException: not authorized" });
  });

  it("logs a timeout as upstream status 0 and never adds upstream fields to successful calls", async () => {
    const hanging: ModelClient = { converse: () => new Promise<ModelResult>(() => undefined) };
    const slow = harness({ model: hanging, timeoutMs: 30 });
    await slow.handle(adviseRequest(adviseBody()));
    expect(slow.logs.at(-1)).toMatchObject({ outcome: "timeout", upstreamStatus: 0, upstreamError: "timeout" });
    const ok = harness();
    await ok.handle(adviseRequest(adviseBody()));
    expect(ok.logs.at(-1)?.upstreamStatus).toBeUndefined();
    expect(ok.logs.at(-1)?.upstreamError).toBeUndefined();
  });

  it("every advise reply has the same safe key set", async () => {
    const h = harness({ config: resolveConfig({}) });
    const body = (await h.handle(adviseRequest(adviseBody()))).json();
    expect(Object.keys((await body) as object).sort()).toEqual(["aiAvailable", "layers", "ok", "reason", "requestId"]);
  });
});
