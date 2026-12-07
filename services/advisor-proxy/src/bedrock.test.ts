import { describe, expect, it } from "vitest";
import { converseBody, converseUrl, createBedrockClient, readConverseReply, type FetchLike } from "./bedrock.ts";
import { resolveConfig, type ProxyConfig } from "./config.ts";
import { TEST_ENV } from "./test-helpers.ts";

const config = (): ProxyConfig => {
  const result = resolveConfig(TEST_ENV);
  if (!result.ok) throw new Error("test config should resolve");
  return result.config;
};

/** Captures the signed request instead of sending it. No network is used. */
const capture = (reply: Response) => {
  const seen: Request[] = [];
  const fetchImpl: FetchLike = async (request) => {
    seen.push(request);
    return reply;
  };
  return { seen, fetchImpl };
};

const okReply = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("Bedrock Converse adapter (mocked, no network)", () => {
  it("signs a POST to the us-east-1 Converse endpoint of the locked model", async () => {
    const { seen, fetchImpl } = capture(okReply({ output: { message: { content: [{ text: "{}" }] } }, stopReason: "end_turn" }));
    const client = createBedrockClient(config(), fetchImpl);
    await client.converse({ system: "s", userText: "u", signal: new AbortController().signal });
    const request = seen[0];
    expect(request?.method).toBe("POST");
    expect(request?.url).toBe("https://bedrock-runtime.us-east-1.amazonaws.com/model/amazon.nova-pro-v1%3A0/converse");
    expect(request?.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=test-access-key-id\/\d{8}\/us-east-1\/bedrock\/aws4_request/);
    expect(request?.headers.get("x-amz-date")).toMatch(/^\d{8}T\d{6}Z$/);
    const body = (await request?.json()) as Record<string, unknown>;
    expect(body["inferenceConfig"]).toEqual({ maxTokens: 1024 });
    expect(body["guardrailConfig"]).toEqual({ guardrailIdentifier: "testguardrail01", guardrailVersion: "1", trace: "enabled" });
    expect(body["system"]).toEqual([{ text: "s" }]);
  });

  it("includes an image block only when an image is attached", () => {
    const withImage = converseBody(config(), { system: "s", userText: "u", image: { format: "png", base64: "AAAA" } });
    expect(withImage.messages[0]?.content).toEqual([{ text: "u" }, { image: { format: "png", source: { bytes: "AAAA" } } }]);
    const without = converseBody(config(), { system: "s", userText: "u" });
    expect(without.messages[0]?.content).toEqual([{ text: "u" }]);
  });

  it("uses the cross-region profile id in the path when configured", () => {
    expect(converseUrl({ region: "us-east-1", modelId: "us.amazon.nova-pro-v1:0" })).toBe(
      "https://bedrock-runtime.us-east-1.amazonaws.com/model/us.amazon.nova-pro-v1%3A0/converse",
    );
  });

  it("reads text output and guardrail interventions", () => {
    expect(readConverseReply({ output: { message: { content: [{ text: "a" }, { text: "b" }] } }, stopReason: "end_turn" })).toEqual({
      kind: "output",
      text: "ab",
    });
    expect(readConverseReply({ stopReason: "guardrail_intervened", output: { message: { content: [{ text: "blocked" }] } } })).toEqual({
      kind: "guardrail_intervened",
    });
    expect(readConverseReply("nonsense")).toEqual({ kind: "error" });
  });

  it("turns any provider error into a plain error without reading its body", async () => {
    const { fetchImpl } = capture(new Response('{"message":"arn:aws:bedrock:secret detail"}', { status: 403 }));
    const result = await createBedrockClient(config(), fetchImpl).converse({ system: "s", userText: "u", signal: new AbortController().signal });
    expect(result).toEqual({ kind: "error" });
  });
});
