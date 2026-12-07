/**
 * Answers the Workbench's advisor requests inside the browser with the
 * real proxy handler (real request checks, model lock, limits, Layer 3
 * schema) and a scripted model client. No AI model is called and no
 * request leaves the machine: the advisor host is a reserved .invalid
 * name that Playwright fulfils itself.
 */
import type { Page } from "@playwright/test";
import type { ModelClient, ModelResult } from "../services/advisor-proxy/src/bedrock.ts";
import { resolveConfig } from "../services/advisor-proxy/src/config.ts";
import type { AdviseRequest } from "../services/advisor-proxy/src/contract.ts";
import { createHandler } from "../services/advisor-proxy/src/handler.ts";
import { InMemoryLimiter } from "../services/advisor-proxy/src/limiter.ts";

export const ADVISOR_HOST = "advisor.e2e.invalid";

/** Made-up settings in the approved shape. They are never sent anywhere. */
const CONFIGURED = {
  AWS_REGION: "us-east-1",
  BEDROCK_MODEL_ID: "amazon.nova-pro-v1:0",
  BEDROCK_GUARDRAIL_ID: "e2eguardrail",
  BEDROCK_GUARDRAIL_VERSION: "1",
  AWS_ACCESS_KEY_ID: "e2e-access-key-id",
  AWS_SECRET_ACCESS_KEY: "e2e-secret-value",
  CLIENT_KEY_SALT: "e2e-salt",
};

/** A correct fix for the raw-input preset, in the advisor reply format. */
export const SAFE_REPLY = JSON.stringify({
  patch: [{ file: "tsx", find: '<input type="text" name="location" />', replace: '<Field label="Location" name="location" />' }],
  explanation: "Replaces the raw input with the shared field, which renders a visible label bound to the input.",
  wcagCriteria: ["1.3.1", "3.3.2", "4.1.2"],
  limitations: "Check the label wording with people who use the form.",
});

export interface AdvisorDouble {
  modelCalls: number;
  requests: AdviseRequest[];
}

export const installAdvisorDouble = async (page: Page, mode: "configured" | "not_configured", origin: string): Promise<AdvisorDouble> => {
  const double: AdvisorDouble = { modelCalls: 0, requests: [] };
  const model: ModelClient = {
    converse: async (): Promise<ModelResult> => {
      double.modelCalls += 1;
      return { kind: "output", text: SAFE_REPLY };
    },
  };
  const handler = createHandler({
    config: resolveConfig(mode === "configured" ? CONFIGURED : {}),
    workbenchOrigin: origin,
    limiter: new InMemoryLimiter(),
    model,
    log: () => undefined,
  });
  await page.route(`https://${ADVISOR_HOST}/**`, async (route) => {
    const request = route.request();
    const body = request.postDataBuffer();
    if (request.method() === "POST" && body) {
      try {
        double.requests.push(JSON.parse(body.toString("utf8")) as AdviseRequest);
      } catch {
        // malformed bodies are still passed to the handler, which rejects them
      }
    }
    const response = await handler(
      new Request(request.url(), { method: request.method(), headers: request.headers(), ...(body ? { body: new Uint8Array(body) } : {}) }),
      "127.0.0.1",
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  return double;
};
