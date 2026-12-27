import { describe, expect, it } from "vitest";
import { converseBody, converseUrl, createBedrockClient, readConverseReply, sanitiseUpstreamError, type FetchLike } from "./bedrock.ts";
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

  it("reports provider errors as status plus a sanitised type and message, for the log only", async () => {
    const body = JSON.stringify({ message: "User: arn:aws:iam::123456789012:user/proxy is not authorized to perform: bedrock:InvokeModel" });
    const headers = { "x-amzn-errortype": "AccessDeniedException:http://internal.amazon.com/coral/com.amazon.bedrock/" };
    const { fetchImpl } = capture(new Response(body, { status: 403, headers }));
    const result = await createBedrockClient(config(), fetchImpl).converse({ system: "s", userText: "u", signal: new AbortController().signal });
    expect(result).toEqual({ kind: "error", upstreamStatus: 403, upstreamError: "AccessDeniedException: User: [arn] is not authorized to perform: bedrock:InvokeModel" });
  });

  it("caps the logged error at 180 characters and copes with a non-JSON body", async () => {
    const long = new Response(JSON.stringify({ message: "x".repeat(500) }), { status: 400, headers: { "x-amzn-errortype": "ValidationException" } });
    const one = await createBedrockClient(config(), capture(long).fetchImpl).converse({ system: "s", userText: "u", signal: new AbortController().signal });
    expect(one.kind === "error" && one.upstreamError?.length).toBe(180);
    const html = new Response("<html>bad gateway</html>", { status: 502 });
    const two = await createBedrockClient(config(), capture(html).fetchImpl).converse({ system: "s", userText: "u", signal: new AbortController().signal });
    expect(two).toEqual({ kind: "error", upstreamStatus: 502, upstreamError: "no error details" });
    expect(sanitiseUpstreamError(`key ${["AK", "IA"].join("")}ABCDEFGHIJKLMNOP account 123456789012`)).toBe("key [key-id] account [account]");
  });

  it("reports a network failure as status 0 and rethrows an abort", async () => {
    const failing: FetchLike = async () => {
      throw new TypeError("fetch failed");
    };
    const result = await createBedrockClient(config(), failing).converse({ system: "s", userText: "u", signal: new AbortController().signal });
    expect(result).toEqual({ kind: "error", upstreamStatus: 0, upstreamError: "network error: TypeError" });
    const controller = new AbortController();
    controller.abort();
    await expect(createBedrockClient(config(), failing).converse({ system: "s", userText: "u", signal: controller.signal })).rejects.toThrow();
  });

  it("signs the double-encoded model path that SigV4 expects for non-S3 services", async () => {
    const { seen, fetchImpl } = capture(okReply({ output: { message: { content: [{ text: "{}" }] } } }));
    await createBedrockClient(config(), fetchImpl).converse({ system: "s", userText: "u", signal: new AbortController().signal, });
    // The wire path keeps %3A; aws4fetch canonicalises it as %253A, which is what Bedrock verifies.
    expect(new URL(seen[0]?.url ?? "").pathname).toBe("/model/amazon.nova-pro-v1%3A0/converse");
    expect(seen[0]?.headers.get("authorization")).toMatch(/SignedHeaders=[a-z0-9;-]*host[a-z0-9;-]*x-amz-date/);
  });
});
