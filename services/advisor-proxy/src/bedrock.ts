/**
 * Amazon Bedrock Converse adapter, signed with SigV4 by aws4fetch. Every
 * call carries the configured guardrail and the server-side token cap.
 * Provider error bodies never reach a reply. Only the error type and the
 * provider's short message, sanitised and capped, reach the server log.
 */
import { AwsClient } from "aws4fetch";
import type { ProxyConfig } from "./config.ts";
import { MAX_OUTPUT_TOKENS } from "./limits.ts";

export interface ModelInput {
  system: string;
  userText: string;
  image?: { format: "png" | "jpeg"; base64: string } | undefined;
  signal: AbortSignal;
}

/**
 * Upstream diagnostics travel only to the server log, never to the browser.
 * `upstreamStatus` is the provider's HTTP status, or 0 for a network error.
 */
export interface UpstreamDiagnostics {
  upstreamStatus?: number;
  upstreamError?: string;
  /** Why a model reply failed layer 3: parse error kind and position, or schema field paths. Never reply text. */
  validationDetail?: string;
}

export type ModelResult =
  | { kind: "output"; text: string }
  | { kind: "guardrail_intervened" }
  | ({ kind: "error" } & UpstreamDiagnostics);

export const UPSTREAM_ERROR_MAX_CHARS = 180;
const UPSTREAM_BODY_MAX_CHARS = 4_096;

/**
 * Makes a provider error safe to log: resource names, account numbers and
 * key ids are replaced, control characters removed, length capped.
 */
export const sanitiseUpstreamError = (text: string): string =>
  text
    .replace(/arn:aws[a-z-]*:[^\s"',;)]+/gi, "[arn]")
    .replace(/(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/g, "[key-id]")
    .replace(/(?<!\d)\d{12}(?!\d)/g, "[account]")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, UPSTREAM_ERROR_MAX_CHARS);

/** Error type header plus the provider's JSON `message`, sanitised. Reads at most 4 KB of the body. */
export const describeUpstreamError = async (response: Response): Promise<string> => {
  const type = (response.headers.get("x-amzn-errortype") ?? "").split(":")[0]?.trim() ?? "";
  let message = "";
  try {
    const text = (await response.text()).slice(0, UPSTREAM_BODY_MAX_CHARS);
    const json = JSON.parse(text) as Record<string, unknown>;
    const value = json["message"] ?? json["Message"];
    if (typeof value === "string") message = value;
  } catch {
    // no readable JSON message
  }
  return sanitiseUpstreamError([type, message].filter(Boolean).join(": ") || "no error details");
};

export interface ModelClient {
  converse(input: ModelInput): Promise<ModelResult>;
}

export type FetchLike = (request: Request, init?: { signal?: AbortSignal }) => Promise<Response>;

export const converseUrl = (config: Pick<ProxyConfig, "region" | "modelId">): string =>
  `https://bedrock-runtime.${config.region}.amazonaws.com/model/${encodeURIComponent(config.modelId)}/converse`;

/** The exact Converse request body. Exported for tests. */
export const converseBody = (config: Pick<ProxyConfig, "guardrailId" | "guardrailVersion">, input: Omit<ModelInput, "signal">) => ({
  messages: [
    {
      role: "user",
      content: [
        { text: input.userText },
        ...(input.image ? [{ image: { format: input.image.format, source: { bytes: input.image.base64 } } }] : []),
      ],
    },
  ],
  system: [{ text: input.system }],
  inferenceConfig: { maxTokens: MAX_OUTPUT_TOKENS },
  guardrailConfig: {
    guardrailIdentifier: config.guardrailId,
    guardrailVersion: config.guardrailVersion,
    trace: "enabled",
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads only the fields the proxy needs from a Converse reply. */
export const readConverseReply = (json: unknown): ModelResult => {
  if (!isRecord(json)) return { kind: "error" };
  if (json["stopReason"] === "guardrail_intervened") return { kind: "guardrail_intervened" };
  const output = json["output"];
  const message = isRecord(output) ? output["message"] : undefined;
  const content = isRecord(message) ? message["content"] : undefined;
  if (!Array.isArray(content)) return { kind: "error" };
  const text = content
    .map((block) => (isRecord(block) && typeof block["text"] === "string" ? block["text"] : ""))
    .join("");
  return { kind: "output", text };
};

export const createBedrockClient = (config: ProxyConfig, fetchImpl: FetchLike): ModelClient => {
  const aws = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "bedrock",
    region: config.region,
    retries: 0,
  });
  return {
    async converse(input) {
      const signed = await aws.sign(converseUrl(config), {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(converseBody(config, input)),
      });
      let response: Response;
      try {
        response = await fetchImpl(signed, { signal: input.signal });
      } catch (error) {
        // Abort errors propagate so the caller can report a timeout.
        if (input.signal.aborted) throw error;
        const name = error instanceof Error ? error.name : "unknown";
        return { kind: "error", upstreamStatus: 0, upstreamError: sanitiseUpstreamError(`network error: ${name}`) };
      }
      if (!response.ok) {
        // The details go to the server log only; the caller sees a plain "unavailable".
        return { kind: "error", upstreamStatus: response.status, upstreamError: await describeUpstreamError(response) };
      }
      let json: unknown;
      try {
        json = await response.json();
      } catch (error) {
        if (input.signal.aborted) throw error;
        return { kind: "error" };
      }
      return readConverseReply(json);
    },
  };
};
