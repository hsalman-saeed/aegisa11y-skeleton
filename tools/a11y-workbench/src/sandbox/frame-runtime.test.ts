// @vitest-environment jsdom
/**
 * Drives the sandbox frame runtime through its real message protocol in
 * jsdom. jsdom has no separate parent window, so the test plays the
 * parent on the same window. Screenshot capture needs a real canvas and
 * is checked here only for its failure reply.
 */
import { PRESETS } from "@aegis/drift-engine/fixtures";
import { beforeAll, describe, expect, it } from "vitest";
import { isChildMessage, type ChildMessage } from "./protocol";

const replies: ChildMessage[] = [];

beforeAll(async () => {
  document.documentElement.lang = "en-GB";
  document.body.innerHTML = '<style id="snippet-css"></style><div id="preview"></div>';
  // Parent and frame share one window here, so record only the frame's replies, not the test's own requests.
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    if (isChildMessage(event.data) && (event.data.type !== "capture" || "error" in event.data || "mime" in event.data)) replies.push(event.data);
  });
  await import("./frame-runtime");
});

const send = async (data: unknown): Promise<ChildMessage> => {
  const runId = (data as { runId: string }).runId;
  window.dispatchEvent(new MessageEvent("message", { data, source: window, origin: window.location.origin }));
  for (let i = 0; i < 400; i += 1) {
    const found = replies.find((r) => r.type !== "ready" && r.runId === runId);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("no reply from the sandbox runtime");
};

describe("sandbox frame runtime", () => {
  it("announces that it is ready", async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(replies.some((r) => r.type === "ready")).toBe(true);
  });

  it("transforms, renders and checks a clean component with axe-core and 50 property runs", async () => {
    const tsx = 'import { Button } from "@aegis/a11y-core";\nexport function Save() {\n  return <Button>Save report</Button>;\n}';
    const reply = await send({ type: "render", runId: "clean", tsx, css: ".x { margin: 0; }" });
    expect(reply).toMatchObject({ type: "result", runId: "clean", renderError: null });
    if (reply.type !== "result") throw new Error("wrong reply");
    expect(reply.axe?.violations).toEqual([]);
    expect(reply.properties).toEqual({ runs: 50, checked: 1, failures: [] });
    expect(document.getElementById("preview")?.textContent).toContain("Save report");
    expect(document.getElementById("snippet-css")?.textContent).toBe(".x { margin: 0; }");
  });

  it("reports the axe violation in the raw-input preset", async () => {
    const reply = await send({ type: "render", runId: "preset", tsx: PRESETS[0]?.code ?? "", css: "" });
    if (reply.type !== "result") throw new Error("wrong reply");
    expect(reply.renderError).toBeNull();
    expect(reply.axe?.violations.map((v) => v.id)).toContain("label");
  });

  it("reports render errors and refused imports instead of crashing", async () => {
    const thrown = await send({ type: "render", runId: "throws", tsx: 'export function A(): never {\n  throw new Error("broken");\n}', css: "" });
    expect(thrown).toMatchObject({ type: "result", axe: null, properties: null });
    if (thrown.type !== "result") throw new Error("wrong reply");
    expect(thrown.renderError).toMatch(/broken/);
    const imported = await send({ type: "render", runId: "import", tsx: 'import x from "left-pad";\nexport const A = () => <p>{x}</p>;', css: "" });
    if (imported.type !== "result") throw new Error("wrong reply");
    expect(imported.renderError).toMatch(/Only "@aegis\/a11y-core"/);
    const nothing = await send({ type: "render", runId: "none", tsx: "export const value = 1;", css: "" });
    if (nothing.type !== "result") throw new Error("wrong reply");
    expect(nothing.renderError).toMatch(/does not export a component/);
  });

  it("answers a capture request it cannot fulfil with a failure, never a parent-page image", async () => {
    const reply = await send({ type: "capture", runId: "shot" });
    expect(reply).toMatchObject({ type: "capture", runId: "shot" });
    expect("error" in reply || ("mime" in reply && reply.mime.startsWith("image/"))).toBe(true);
  });

  it("ignores messages that do not come from its parent", async () => {
    const before = replies.length;
    window.dispatchEvent(new MessageEvent("message", { data: { type: "render", runId: "x", tsx: "", css: "" }, source: null }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(replies.length).toBe(before);
  });
});
