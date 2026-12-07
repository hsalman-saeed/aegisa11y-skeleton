// @vitest-environment jsdom
import { MAX_IMAGE_BYTES } from "@aegis/a11y-core";
import { afterEach, describe, expect, it } from "vitest";
import { fakeSandboxFactory } from "../test-support";
import { MIN_CAPTURE_WIDTH, captureSteps, dataUrlBytes, fitWithinLimit } from "./capture-plan";
import { IframeSandbox, guardSandbox, validateCapture } from "./host";
import { runPreviewProperties } from "./properties";
import { PROPERTY_RUNS, SANDBOX_TIMEOUT_MS, isChildMessage, isParentMessage } from "./protocol";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3];
const pngUrl = `data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`;

afterEach(() => {
  document.body.replaceChildren();
});

describe("sandbox frame", () => {
  it("uses scripts without same-origin access and a five-second timeout", () => {
    const container = document.createElement("div");
    document.body.append(container);
    const sandbox = new IframeSandbox(container);
    const frame = container.querySelector("iframe");
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("title")).toBe("Sandboxed preview");
    expect(frame?.getAttribute("src")).toBe("/sandbox.html");
    expect(SANDBOX_TIMEOUT_MS).toBe(5_000);
    expect(PROPERTY_RUNS).toBe(50);
    sandbox.destroy();
  });

  it("destroys and recreates the frame when no result arrives in time", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const sandbox = new IframeSandbox(container, "about:blank", 30);
    const first = container.querySelector("iframe");
    expect(await sandbox.render("export const A = () => <p>x</p>;", "")).toEqual({ kind: "timeout" });
    const second = container.querySelector("iframe");
    expect(second).not.toBeNull();
    expect(second).not.toBe(first);
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
    sandbox.destroy();
  });

  it("accepts a result only from its own frame and for the current run", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const sandbox = new IframeSandbox(container, "about:blank", 500);
    const frame = container.querySelector("iframe") as HTMLIFrameElement;
    const post = (data: unknown, source: Window | null) => window.dispatchEvent(new MessageEvent("message", { data, source }));
    post({ type: "ready" }, frame.contentWindow);
    const originalPost = frame.contentWindow?.postMessage.bind(frame.contentWindow);
    let runId = "";
    if (frame.contentWindow) {
      frame.contentWindow.postMessage = ((message: { runId: string }) => {
        runId = message.runId;
      }) as Window["postMessage"];
    }
    const pending = sandbox.render("export const A = () => <p>x</p>;", "");
    await new Promise((r) => setTimeout(r, 0));
    const result = { type: "result", runId, axe: { violations: [], passes: 1, incomplete: 0 }, properties: { runs: 50, checked: 0, failures: [] }, renderError: null };
    post({ ...result, renderError: "from elsewhere" }, window);
    post({ ...result, runId: "other-run" }, frame.contentWindow);
    post(result, frame.contentWindow);
    expect(await pending).toEqual({ kind: "result", axe: result.axe, properties: result.properties, renderError: null });
    if (originalPost && frame.contentWindow) frame.contentWindow.postMessage = originalPost;
    sandbox.destroy();
  });

  it("refuses unsafe code before posting anything", async () => {
    const { sandbox } = fakeSandboxFactory();
    const guarded = guardSandbox(sandbox);
    const outcome = await guarded.render('export const A = () => { fetch("https://x.invalid"); return null; };', "");
    expect(outcome.kind).toBe("not_safe");
    expect(sandbox.renders).toHaveLength(0);
  });
});

describe("sandbox request order", () => {
  it("queues a capture behind a running render instead of cutting it short", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const sandbox = new IframeSandbox(container, "about:blank", 500);
    const frame = container.querySelector("iframe") as HTMLIFrameElement;
    const win = frame.contentWindow as Window;
    const sent: { type: string; runId: string }[] = [];
    win.postMessage = ((message: { type: string; runId: string }) => {
      sent.push(message);
    }) as Window["postMessage"];
    const post = (data: unknown) => window.dispatchEvent(new MessageEvent("message", { data, source: win }));
    post({ type: "ready" });
    const rendering = sandbox.render("export const A = () => <p>x</p>;", "");
    const capturing = sandbox.capture();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.map((m) => m.type)).toEqual(["render"]);
    const result = { type: "result", runId: sent[0]?.runId, axe: { violations: [], passes: 1, incomplete: 0 }, properties: { runs: 50, checked: 0, failures: [] }, renderError: null };
    post(result);
    expect((await rendering).kind).toBe("result");
    await new Promise((r) => setTimeout(r, 0));
    expect(sent.map((m) => m.type)).toEqual(["render", "capture"]);
    post({ type: "capture", runId: sent[1]?.runId, error: "failed" });
    expect(await capturing).toEqual({ kind: "failed" });
    sandbox.destroy();
  });
});

describe("capture checks", () => {
  it("accepts only a real PNG or JPEG of the stated type within the size limit", () => {
    const bytes = PNG.length;
    expect(validateCapture({ type: "capture", runId: "r", mime: "image/png", dataUrl: pngUrl, bytes })?.bytes).toBe(bytes);
    expect(validateCapture({ type: "capture", runId: "r", mime: "image/jpeg", dataUrl: pngUrl, bytes })).toBeNull();
    expect(validateCapture({ type: "capture", runId: "r", mime: "image/png", dataUrl: pngUrl.replace("image/png", "image/jpeg"), bytes })).toBeNull();
    expect(validateCapture({ type: "capture", runId: "r", mime: "image/png", dataUrl: `data:image/png;base64,${btoa("GIF89a....")}`, bytes: 10 })).toBeNull();
    expect(validateCapture({ type: "capture", runId: "r", mime: "image/png", dataUrl: pngUrl, bytes: bytes + 1 })).toBeNull();
  });

  it("tries PNG, then JPEG at 0.85, 0.7 and 0.55, then smaller widths down to 320 px", () => {
    const steps = captureSteps(1000);
    expect(steps.slice(0, 4)).toEqual([
      { format: "png", width: 1000 },
      { format: "jpeg", quality: 0.85, width: 1000 },
      { format: "jpeg", quality: 0.7, width: 1000 },
      { format: "jpeg", quality: 0.55, width: 1000 },
    ]);
    expect(steps.slice(4).map((s) => s.width)).toEqual([750, 563, 422, 317].filter((w) => w >= MIN_CAPTURE_WIDTH));
  });

  it("returns the first result within the limit, or null when nothing fits", async () => {
    const big = `data:image/png;base64,${"A".repeat(Math.ceil((MAX_IMAGE_BYTES + 10) / 3) * 4)}`;
    const small = "data:image/jpeg;base64,/9j/AAAA";
    const seen: string[] = [];
    const fitted = await fitWithinLimit(800, async (step) => {
      seen.push(step.format === "png" ? "png" : `jpeg@${step.quality}`);
      return step.format === "jpeg" && step.quality === 0.7 ? small : big;
    });
    expect(fitted?.step).toEqual({ format: "jpeg", quality: 0.7, width: 800 });
    expect(seen).toEqual(["png", "jpeg@0.85", "jpeg@0.7"]);
    expect(await fitWithinLimit(800, async () => big)).toBeNull();
    expect(dataUrlBytes("data:image/png;base64,AAAA")).toBe(3);
  });
});

describe("sandbox messages", () => {
  it("rejects malformed messages on both sides", () => {
    expect(isParentMessage({ type: "render", runId: "r", tsx: "x", css: "" })).toBe(true);
    expect(isParentMessage({ type: "render", runId: "r", tsx: 1 })).toBe(false);
    expect(isParentMessage({ type: "run", runId: "r" })).toBe(false);
    expect(isChildMessage({ type: "ready" })).toBe(true);
    expect(isChildMessage({ type: "result", runId: "r", axe: null, properties: null, renderError: null })).toBe(true);
    expect(isChildMessage({ type: "result", runId: "r", axe: { violations: "x" }, properties: null, renderError: null })).toBe(false);
    expect(isChildMessage({ type: "capture", runId: "r", mime: "image/gif", dataUrl: "", bytes: 0 })).toBe(false);
  });
});

describe("preview properties", () => {
  const preview = (html: string): HTMLElement => {
    const root = document.createElement("div");
    root.innerHTML = html;
    document.body.append(root);
    return root;
  };

  it("passes named, reachable controls with 50 runs", () => {
    const result = runPreviewProperties(preview('<label for="a">Name</label><input id="a"><button>Save</button><a href="#x">Read more</a>'));
    expect(result).toEqual({ runs: 50, checked: 3, failures: [] });
  });

  it("finds an unnamed control and a positive tabindex", () => {
    const result = runPreviewProperties(preview('<button></button><span tabindex="2">Odd</span>'));
    expect(result.failures).toHaveLength(2);
    expect(result.failures[0]).toMatch(/accessible name/);
    expect(result.failures[1]).toMatch(/positive tabindex/);
  });

  it("finds focusable content inside aria-hidden", () => {
    expect(runPreviewProperties(preview('<div aria-hidden="true"><a href="#a">Hidden link</a></div>')).failures).toHaveLength(1);
  });
});
