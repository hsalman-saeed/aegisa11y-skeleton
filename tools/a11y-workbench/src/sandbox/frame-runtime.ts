/**
 * Sandbox frame runtime. This is the only module in the repository that
 * runs snippet code. It is bundled into the sandbox page alone, which
 * loads in an iframe with scripts but without same-origin access, under a
 * content security policy that blocks every network connection.
 *
 * The parent only posts code that passed the render-safety check. Here
 * the code is transformed with Sucrase, run with access to the shared
 * foundation only, rendered, then checked with axe-core and fast-check.
 * Screenshot capture covers this frame's preview root and nothing else.
 */
import * as core from "@aegis/a11y-core";
import axe from "axe-core";
import { toJpeg, toPng } from "html-to-image";
import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { transform } from "sucrase";
import { fitWithinLimit, type CaptureStep } from "./capture-plan";
import { runPreviewProperties } from "./properties";
import { PROPERTY_RUNS, isParentMessage, type AxeSummary, type ChildMessage } from "./protocol";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const previewRoot = document.getElementById("preview");
const styleSlot = document.getElementById("snippet-css");
let root: Root | null = null;

const reply = (message: ChildMessage, origin: string): void => {
  window.parent.postMessage(message, origin);
};

type Props = { children?: React.ReactNode; onError: (message: string) => void };
type State = { failed: boolean };

class Boundary extends React.Component<Props, State> {
  override state: State = { failed: false };
  static getDerivedStateFromError(): State {
    return { failed: true };
  }
  override componentDidCatch(error: unknown): void {
    this.props.onError(error instanceof Error ? error.message.slice(0, 300) : "The component threw an error.");
  }
  override render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

const requireShim = (name: string): unknown => {
  if (name === "@aegis/a11y-core") return core;
  throw new Error(`Only "@aegis/a11y-core" can be imported in the sandbox.`);
};

/** Turns the snippet into a component: the default export, or the first exported function. */
const loadComponent = (tsx: string): React.ComponentType => {
  const { code } = transform(tsx, { transforms: ["typescript", "jsx", "imports"], jsxRuntime: "classic", production: true });
  const module = { exports: {} as Record<string, unknown> };
  // The single allowed use of the Function constructor in this repository.
  const run = new Function("React", "require", "module", "exports", code) as (
    react: typeof React,
    load: (name: string) => unknown,
    mod: typeof module,
    exp: Record<string, unknown>,
  ) => void;
  run(React, requireShim, module, module.exports);
  const exported = module.exports;
  const candidate =
    typeof exported["default"] === "function"
      ? exported["default"]
      : Object.values(exported).find((value) => typeof value === "function");
  if (typeof candidate !== "function") throw new Error("The snippet does not export a component.");
  return candidate as React.ComponentType;
};

const summariseAxe = async (target: Element): Promise<AxeSummary> => {
  // preload: false stops axe-core fetching stylesheets, which the frame's policy blocks anyway.
  const results = await axe.run(target, { runOnly: { type: "tag", values: AXE_TAGS }, preload: false });
  return {
    violations: results.violations.map((v) => ({ id: v.id, impact: v.impact ?? "unknown", help: v.help, nodes: v.nodes.length })),
    passes: results.passes.length,
    incomplete: results.incomplete.length,
  };
};

const render = async (runId: string, tsx: string, css: string, origin: string): Promise<void> => {
  if (!previewRoot) return;
  let renderError: string | null = null;
  try {
    root?.unmount();
    previewRoot.replaceChildren();
    if (styleSlot) styleSlot.textContent = css;
    const Component = loadComponent(tsx);
    const mount = document.createElement("div");
    previewRoot.append(mount);
    root = createRoot(mount);
    const onError = (message: string): void => {
      renderError = message;
    };
    flushSync(() => {
      root?.render(
        React.createElement(core.AegisRoot, {
          theme: "civic",
          initialPath: "/",
          children: React.createElement(Boundary, { onError }, React.createElement(Component)),
        }),
      );
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  } catch (error) {
    renderError = error instanceof Error ? error.message.slice(0, 300) : "The snippet could not run.";
  }
  if (renderError !== null) {
    reply({ type: "result", runId, axe: null, properties: null, renderError }, origin);
    return;
  }
  try {
    const axeSummary = await summariseAxe(previewRoot);
    const properties = runPreviewProperties(previewRoot, PROPERTY_RUNS);
    reply({ type: "result", runId, axe: axeSummary, properties, renderError: null }, origin);
  } catch {
    reply({ type: "result", runId, axe: null, properties: null, renderError: "The checks could not run on the preview." }, origin);
  }
};

const capture = async (runId: string, origin: string): Promise<void> => {
  if (!previewRoot) {
    reply({ type: "capture", runId, error: "failed" }, origin);
    return;
  }
  try {
    const width = previewRoot.scrollWidth || previewRoot.clientWidth || 640;
    const height = previewRoot.scrollHeight || previewRoot.clientHeight || 480;
    const background = getComputedStyle(document.body).backgroundColor;
    const shoot = (step: CaptureStep): Promise<string> => {
      const scale = step.width / width;
      const options = {
        pixelRatio: 1,
        skipFonts: true,
        backgroundColor: background,
        canvasWidth: step.width,
        canvasHeight: Math.max(1, Math.round(height * scale)),
      };
      return step.format === "png" ? toPng(previewRoot, options) : toJpeg(previewRoot, { ...options, quality: step.quality });
    };
    const fitted = await fitWithinLimit(width, shoot);
    if (!fitted) {
      reply({ type: "capture", runId, error: "too_large" }, origin);
      return;
    }
    const mime = fitted.step.format === "png" ? "image/png" : "image/jpeg";
    reply({ type: "capture", runId, mime, dataUrl: fitted.dataUrl, bytes: fitted.bytes }, origin);
  } catch {
    reply({ type: "capture", runId, error: "failed" }, origin);
  }
};

window.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.source !== window.parent || !isParentMessage(event.data)) return;
  const origin = event.origin && event.origin !== "null" ? event.origin : "*";
  const message = event.data;
  if (message.type === "render") void render(message.runId, message.tsx, message.css, origin);
  else void capture(message.runId, origin);
});

window.parent.postMessage({ type: "ready" } satisfies ChildMessage, "*");
