/**
 * Amazon Bedrock Converse adapter, signed with SigV4 by aws4fetch. Every
 * call carries the configured guardrail and the server-side token cap.
 * Provider error bodies are never read into a reply or a log.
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

export type ModelResult = { kind: "output"; text: string } | { kind: "guardrail_intervened" } | { kind: "error" };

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
      // Abort errors propagate so the caller can report a timeout.
      const response = await fetchImpl(signed, { signal: input.signal });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return { kind: "error" };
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
