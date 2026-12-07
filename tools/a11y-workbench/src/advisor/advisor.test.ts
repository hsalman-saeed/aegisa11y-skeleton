import { REASON_CODES, allLayers, type AdviseResponse, type ReasonCode } from "@aegis/advisor-proxy/contract";
import { ADVISOR_REASONS } from "@aegis/a11y-core";
import { describe, expect, it } from "vitest";
import { diffLines } from "../components/ChangeView";
import { createAdvisorClient, isAdviseResponse, localReply } from "./client";
import { RECORDED_RESPONSE } from "./recorded";
import { deriveSteps } from "./stepper";

const request = { idempotencyKey: "00000000-0000-4000-8000-000000000001", finding: { rule: "r", message: "m" }, tsx: "x" };

describe("advisor client", () => {
  it("uses the same nine reasons as the approved copy", () => {
    expect([...REASON_CODES]).toEqual([...ADVISOR_REASONS]);
  });

  it("answers locally and honestly without a proxy address", async () => {
    const client = createAdvisorClient(null);
    expect(client.remote).toBe(false);
    expect(await client.capability()).toMatchObject({ aiAvailable: false, reason: "not_configured" });
    expect(await client.advise(request)).toMatchObject({ ok: false, reason: "not_configured" });
    const simulated = await client.advise({ ...request, simulate: true });
    expect(simulated.reason).toBe("simulated_unavailable");
    expect(simulated.layers.every((l) => l.status === "Skipped (simulated)")).toBe(true);
  });

  it("maps network failures and malformed replies to unavailable", async () => {
    const failing = createAdvisorClient("https://proxy.test", async () => {
      throw new TypeError("network");
    });
    expect((await failing.advise(request)).reason).toBe("unavailable");
    expect((await failing.capability()).reason).toBe("unavailable");
    const malformed = createAdvisorClient("https://proxy.test", async () => new Response(JSON.stringify({ ok: true, candidate: { status: "VERIFIED" } })));
    expect((await malformed.advise(request)).reason).toBe("unavailable");
  });

  it("posts to the proxy only, without credentials", async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const client = createAdvisorClient("https://proxy.test/", async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(localReply("rate_limited")));
    });
    await client.advise(request);
    expect(calls[0]?.url).toBe("https://proxy.test/v1/advise");
    expect(calls[0]?.init?.credentials).toBe("omit");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual(request);
  });

  it("accepts only UNVERIFIED candidates", () => {
    expect(isAdviseResponse(RECORDED_RESPONSE)).toBe(true);
    const verified = { ...RECORDED_RESPONSE, candidate: { ...RECORDED_RESPONSE.candidate, status: "VERIFIED" } };
    expect(isAdviseResponse(verified)).toBe(false);
  });
});

const done = (response: AdviseResponse) => ({ phase: "done" as const, response, runKind: "live" as const });
const idle = { phase: "idle" as const };

describe("guardrail stepper", () => {
  const expected: Record<ReasonCode, string[]> = {
    not_configured: ["Not reached", "Not reached", "Not reached"],
    unavailable: ["Not reached", "Not reached", "Not reached"],
    rate_limited: ["Not reached", "Blocked", "Not reached"],
    daily_cap_reached: ["Not reached", "Blocked", "Not reached"],
    timeout: ["Failed", "Passed", "Not reached"],
    guardrail_blocked: ["Blocked", "Passed", "Not reached"],
    validation_failed: ["Passed", "Passed", "Blocked"],
    input_rejected: ["Not reached", "Blocked", "Not reached"],
    simulated_unavailable: ["Skipped (simulated)", "Skipped (simulated)", "Skipped (simulated)"],
  };
  const layerCodes: Partial<Record<ReasonCode, string>> = { rate_limited: "request_limit", daily_cap_reached: "daily_limit", timeout: "timed_out", guardrail_blocked: "guardrail_intervened" };

  for (const reason of REASON_CODES) {
    it(`shows only what happened for ${reason}`, () => {
      const statuses = expected[reason];
      const response: AdviseResponse = {
        ok: false,
        aiAvailable: false,
        reason,
        requestId: "x",
        layers: statuses.map((status, i) => ({
          layer: (i + 1) as 1 | 2 | 3,
          status: status as AdviseResponse["layers"][number]["status"],
          code: status === "Blocked" || status === "Failed" ? (layerCodes[reason] ?? "rejected") : "ok",
        })),
      };
      const steps = deriveSteps({ advisor: done(response), layer4: idle, decision: null, editing: false });
      expect(steps.map((s) => s.status)).toEqual([...statuses, "Not reached", "Not reached"]);
    });
  }

  it("labels every replayed step as Recorded", () => {
    const steps = deriveSteps({ advisor: { phase: "done", response: RECORDED_RESPONSE, runKind: "recorded" }, layer4: idle, decision: null, editing: false });
    expect(steps.slice(0, 3).map((s) => s.status)).toEqual(["Recorded", "Recorded", "Recorded"]);
  });

  it("is all Not reached before any request", () => {
    const steps = deriveSteps({ advisor: idle, layer4: idle, decision: null, editing: false });
    expect(steps.map((s) => s.status)).toEqual(Array(5).fill("Not reached"));
    expect(localReply("not_configured").layers).toEqual(allLayers("Not reached", "not_reached"));
  });
});

describe("change view", () => {
  it("marks added and removed lines", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "added", text: "x" },
      { kind: "same", text: "c" },
    ]);
  });
});
