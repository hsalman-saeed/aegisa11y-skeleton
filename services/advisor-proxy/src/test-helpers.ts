/**
 * Shared test fixtures for the proxy. All values are made up; no real
 * credential, guardrail or account is used, and no network call is made.
 */
import { vi } from "vitest";
import type { ModelClient, ModelResult } from "./bedrock.ts";
import { resolveConfig, type ProxyEnvStrings } from "./config.ts";
import { createHandler, type HandlerDeps, type LogEntry } from "./handler.ts";
import { InMemoryLimiter } from "./limiter.ts";

export const TEST_ENV: ProxyEnvStrings = {
  AWS_REGION: "us-east-1",
  BEDROCK_MODEL_ID: "amazon.nova-pro-v1:0",
  BEDROCK_GUARDRAIL_ID: "testguardrail01",
  BEDROCK_GUARDRAIL_VERSION: "1",
  AWS_ACCESS_KEY_ID: "test-access-key-id",
  AWS_SECRET_ACCESS_KEY: "test-secret-access-key-value",
  CLIENT_KEY_SALT: "test-salt-value",
  WORKBENCH_ORIGIN: "https://workbench.test",
};

export const ORIGIN = "https://workbench.test";
export const CLIENT_IP = "198.51.100.23";

export const SNIPPET = [
  'import { Field } from "@aegis/a11y-core";',
  "",
  "export function LocationStep() {",
  "  return (",
  "    <form>",
  '      <Field label="Neighbourhood" name="neighbourhood" />',
  '      <input type="text" name="location" />',
  "    </form>",
  "  );",
  "}",
].join("\n");

export const VALID_CANDIDATE = {
  patch: [{ file: "tsx", find: '<input type="text" name="location" />', replace: '<Field label="Location" name="location" />' }],
  explanation: "Replaces the raw input with the shared field, which renders a visible label bound to the input.",
  wcagCriteria: ["1.3.1", "3.3.2", "4.1.2"],
  limitations: "Check the label wording with a screen reader.",
};

let counter = 0;
/** A fresh valid UUID v4 for each call. */
export const uuid = (): string => {
  counter += 1;
  const tail = counter.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${tail}`;
};

export const adviseBody = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  idempotencyKey: uuid(),
  finding: { rule: "raw-form-control", message: "A raw input has no bound label.", wcag: "1.3.1, 4.1.2" },
  tsx: SNIPPET,
  ...overrides,
});

export const adviseRequest = (body: unknown, headers: Record<string, string> = {}): Request =>
  new Request("https://proxy.test/v1/advise", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

export const outputModel = (value: unknown = VALID_CANDIDATE) => {
  const converse = vi.fn(async (): Promise<ModelResult> => ({
    kind: "output",
    text: typeof value === "string" ? value : JSON.stringify(value),
  }));
  const model: ModelClient = { converse };
  return { model, converse };
};

export interface Harness {
  handle: (request: Request, ip?: string) => Promise<Response>;
  logs: LogEntry[];
  limiter: InMemoryLimiter;
  clock: { now: number };
}

/** A handler with an in-memory limiter, a fixed clock and captured logs. */
export const harness = (overrides: Partial<HandlerDeps> = {}, env: ProxyEnvStrings = TEST_ENV): Harness => {
  const logs: LogEntry[] = [];
  const limiter = new InMemoryLimiter();
  const clock = { now: Date.UTC(2026, 11, 5, 12, 0, 0) };
  const handler = createHandler({
    config: resolveConfig(env),
    workbenchOrigin: ORIGIN,
    limiter,
    model: outputModel().model,
    now: () => clock.now,
    log: (entry) => logs.push(entry),
    ...overrides,
  });
  return { handle: (request, ip = CLIENT_IP) => handler(request, ip), logs, limiter, clock };
};
