/**
 * Parent side of the sandbox. The render-safety check runs here, before
 * any code is posted; unsafe code is never sent to the frame. Messages are
 * accepted only from this host's own frame and only for the current run.
 * A run with no result within the timeout destroys and recreates the frame.
 */
import { checkImage, type ImageMime } from "@aegis/advisor-proxy/image";
import { checkRenderSafety } from "@aegis/drift-engine";
import { checkCssSafety } from "./css-safety";
import { SANDBOX_TIMEOUT_MS, isChildMessage, type AxeSummary, type ChildMessage, type ParentMessage, type PropertySummary } from "./protocol";

export type SandboxOutcome =
  | { kind: "not_safe"; reasons: string[] }
  | { kind: "timeout" }
  | { kind: "result"; axe: AxeSummary | null; properties: PropertySummary | null; renderError: string | null };

export interface AttachedImage {
  mime: ImageMime;
  base64: string;
  bytes: number;
  source: "capture" | "upload";
}

export type CaptureOutcome = { kind: "image"; image: AttachedImage } | { kind: "failed" };

/** What the Workbench needs from a sandbox. Tests provide a fake. */
export interface Sandbox {
  render(tsx: string, css: string): Promise<SandboxOutcome>;
  capture(): Promise<CaptureOutcome>;
  destroy(): void;
}

export type SandboxFactory = (container: HTMLElement) => Sandbox;

/** Wraps any sandbox so unsafe code is refused before it can be posted. */
export const guardSandbox = (inner: Sandbox): Sandbox => ({
  async render(tsx, css) {
    const reasons = [...checkRenderSafety(tsx).reasons, ...checkCssSafety(css)];
    if (reasons.length > 0) return { kind: "not_safe", reasons };
    return inner.render(tsx, css);
  },
  capture: () => inner.capture(),
  destroy: () => inner.destroy(),
});

const DATA_URL = /^data:(image\/png|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Checks a capture message: allowed type, matching data URL, real signature and size. */
export const validateCapture = (message: Extract<ChildMessage, { type: "capture"; dataUrl: string }>): AttachedImage | null => {
  const match = DATA_URL.exec(message.dataUrl);
  if (!match || match[1] !== message.mime) return null;
  const base64 = match[2] ?? "";
  const checked = checkImage(message.mime, base64);
  if (!checked.ok || checked.bytes.length !== message.bytes) return null;
  return { mime: message.mime, base64, bytes: checked.bytes.length, source: "capture" };
};

type Pending = { runId: string; kind: "render" | "capture"; resolve: (message: ChildMessage | null) => void };

/** The real sandbox: an iframe with scripts allowed and no same-origin access. */
export class IframeSandbox implements Sandbox {
  private frame: HTMLIFrameElement | null = null;
  private ready: Promise<void> = Promise.resolve();
  private markReady: () => void = () => undefined;
  private pending: Pending | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly src = "/sandbox.html",
    private readonly timeoutMs = SANDBOX_TIMEOUT_MS,
  ) {
    window.addEventListener("message", this.onMessage);
    this.mount();
  }

  private mount(): void {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("title", "Sandboxed preview");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.className = "wb-sandbox-frame";
    this.ready = new Promise((resolve) => {
      this.markReady = resolve;
    });
    frame.src = this.src;
    this.container.replaceChildren(frame);
    this.frame = frame;
  }

  private reset(): void {
    this.pending?.resolve(null);
    this.pending = null;
    this.frame?.remove();
    this.mount();
  }

  private readonly onMessage = (event: MessageEvent<unknown>): void => {
    if (!this.frame || event.source !== this.frame.contentWindow || !isChildMessage(event.data)) return;
    const message = event.data;
    if (message.type === "ready") {
      this.markReady();
      return;
    }
    const pending = this.pending;
    if (!pending || message.runId !== pending.runId || message.type !== (pending.kind === "render" ? "result" : "capture")) return;
    this.pending = null;
    pending.resolve(message);
  };

  private queue: Promise<unknown> = Promise.resolve();

  /** One request at a time, so a capture can never cut short a render that is still running. */
  private send(message: ParentMessage, kind: Pending["kind"]): Promise<ChildMessage | null> {
    const next = this.queue.then(() => this.sendNow(message, kind));
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async sendNow(message: ParentMessage, kind: Pending["kind"]): Promise<ChildMessage | null> {
    if (!this.frame) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), this.timeoutMs);
    });
    const answered = (async () => {
      await this.ready;
      const result = new Promise<ChildMessage | null>((resolve) => {
        this.pending = { runId: message.runId, kind, resolve };
      });
      // The frame has an opaque origin, so no narrower target origin exists.
      this.frame?.contentWindow?.postMessage(message, "*");
      return result;
    })();
    const outcome = await Promise.race([answered, timedOut]);
    clearTimeout(timer);
    if (outcome === null) this.reset();
    return outcome;
  }

  async render(tsx: string, css: string): Promise<SandboxOutcome> {
    const reply = await this.send({ type: "render", runId: crypto.randomUUID(), tsx, css }, "render");
    if (!reply || reply.type !== "result") return { kind: "timeout" };
    return { kind: "result", axe: reply.axe, properties: reply.properties, renderError: reply.renderError };
  }

  async capture(): Promise<CaptureOutcome> {
    const reply = await this.send({ type: "capture", runId: crypto.randomUUID() }, "capture");
    if (!reply || reply.type !== "capture" || "error" in reply) return { kind: "failed" };
    const image = validateCapture(reply);
    return image ? { kind: "image", image } : { kind: "failed" };
  }

  destroy(): void {
    window.removeEventListener("message", this.onMessage);
    this.pending?.resolve(null);
    this.pending = null;
    this.frame?.remove();
    this.frame = null;
  }
}

export const createIframeSandbox: SandboxFactory = (container) => new IframeSandbox(container);
