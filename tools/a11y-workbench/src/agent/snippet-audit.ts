/**
 * audit_html_snippet: checks an HTML snippet that another site (or the
 * developer) sends, with unmodified axe-core, after a sanitiser removes
 * everything that could run code or load anything. It never fetches a URL
 * and never reads the Workbench's own state. Used by the local action and
 * by the cross-origin bridge action.
 */
import { AUTOMATION_CEILING, MAX_SNIPPET_CHARS, SNIPPET_AUDIT_LIMITS, SNIPPET_AUDIT_UNAVAILABLE, SNIPPET_TOO_LONG } from "@aegis/a11y-core";
import type { AgentResult } from "./page-api";

/** Elements dropped with their content: they run code, load resources or change the document. */
const DROPPED_ELEMENTS = new Set([
  "script", "iframe", "frame", "frameset", "object", "embed", "applet", "link", "meta", "base",
  "style", "noscript", "template", "portal", "foreignobject",
]);
/** Attributes that hold an address or a resource. Removed, except href on links, which becomes "#". */
const URL_ATTRIBUTES = new Set([
  "src", "srcset", "srcdoc", "href", "xlink:href", "action", "formaction", "poster", "data", "background",
  "ping", "cite", "longdesc", "lowsrc", "dynsrc", "manifest", "codebase", "archive", "icon", "profile", "usemap", "imagesrcset",
]);
const LINK_ELEMENTS = new Set(["a", "area"]);
const ADDRESS_VALUE = /(?:^\s*(?:javascript|data|blob|vbscript|file|ftp):)|:\/\/|^\s*\/\//i;
const STYLE_LOADS = /(?:url|image-set|image|cross-fade|element|src)\s*\(|@import|expression\s*\(/i;
const FOCUS_OVERRIDE = /outline(?:-style|-width)?\s*:\s*(?:none|0(?:px)?)\b/i;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const MAX_TARGETS = 3;
const MAX_TARGET_CHARS = 120;

export interface Sanitised {
  root: HTMLElement;
  removed: string[];
  inlineFocusOverrides: number;
}

/** Parses the snippet into an inert document and strips everything that could run or load. */
export const sanitiseSnippet = (html: string, parser: DOMParser = new DOMParser()): Sanitised => {
  const parsed = parser.parseFromString(`<!doctype html><html><head></head><body>${html}</body></html>`, "text/html");
  const removed = new Set<string>();
  for (const element of [...parsed.body.querySelectorAll("*")]) {
    const tag = element.tagName.toLowerCase();
    if (DROPPED_ELEMENTS.has(tag)) {
      if (element.isConnected) element.remove();
      removed.add(`${tag} element`);
      continue;
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith("on")) {
        element.removeAttribute(attribute.name);
        removed.add("event handler attribute");
      } else if (URL_ATTRIBUTES.has(name) || name.endsWith(":href")) {
        if (name === "href" && LINK_ELEMENTS.has(tag)) element.setAttribute("href", "#");
        else element.removeAttribute(attribute.name);
        if (attribute.value.trim() !== "" && attribute.value.trim() !== "#") removed.add("address or resource attribute");
      } else if (name === "style" && STYLE_LOADS.test(attribute.value)) {
        element.removeAttribute(attribute.name);
        removed.add("style that loads a resource");
      } else if (ADDRESS_VALUE.test(attribute.value)) {
        element.removeAttribute(attribute.name);
        removed.add("outside address in an attribute");
      }
    }
  }
  const inlineFocusOverrides = [...parsed.body.querySelectorAll("[style]")].filter((e) => FOCUS_OVERRIDE.test(e.getAttribute("style") ?? "")).length;
  return { root: parsed.body, removed: [...removed].sort(), inlineFocusOverrides };
};

/** "wcag143" becomes "1.4.3"; level tags such as "wcag2aa" are dropped. */
export const wcagCriteria = (tags: readonly string[]): string[] =>
  tags
    .map((tag) => /^wcag(\d)(\d)(\d+)$/.exec(tag))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => `${m[1]}.${m[2]}.${m[3]}`);

const short = (value: string): string => (value.length > MAX_TARGET_CHARS ? `${value.slice(0, MAX_TARGET_CHARS)}…` : value);

type Rgba = [number, number, number, number];

/** Reads a computed colour, which browsers give as rgb() or rgba(). Anything else is unknown. */
export const parseRgb = (value: string): Rgba | null => {
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value.trim());
  if (!m) return null;
  const alphaText = m[4];
  const alpha = alphaText === undefined ? 1 : alphaText.endsWith("%") ? Number(alphaText.slice(0, -1)) / 100 : Number(alphaText);
  return [Number(m[1]), Number(m[2]), Number(m[3]), alpha];
};

const luminance = ([r, g, b]: Rgba): number => {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/** WCAG contrast ratio, cut (never rounded up) to two decimals. */
export const contrastRatio = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return Math.floor(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
};

const over = (top: Rgba, under: Rgba): Rgba => {
  const a = top[3];
  return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
};

export interface ContrastFinding {
  target: string;
  ratio: number;
  required: number;
  foreground: string;
  background: string;
}

const describe = (element: Element): string => {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : "";
  const text = (element.textContent ?? "").trim().replace(/\s+/g, " ");
  return short(`${tag}${id} "${text.slice(0, 40)}"`);
};

/**
 * Text contrast from computed styles only, so it also works where there is
 * no layout, such as a hidden frame. Only text whose background the snippet
 * itself sets is judged; other text is counted for a person to check.
 */
export const staticContrast = (root: ParentNode, view: Window): { findings: ContrastFinding[]; unknownBackground: number } => {
  const findings: ContrastFinding[] = [];
  let unknownBackground = 0;
  for (const element of [...root.querySelectorAll("*")]) {
    const ownText = [...element.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim().length > 0);
    if (!ownText) continue;
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const fg = parseRgb(style.color);
    if (!fg) continue;
    const layers: Rgba[] = [];
    let opaque: Rgba | null = null;
    for (let node: Element | null = element; node && root.contains(node); node = node.parentElement) {
      const bg = parseRgb(view.getComputedStyle(node).backgroundColor);
      if (bg && bg[3] > 0) {
        if (bg[3] >= 1) {
          opaque = bg;
          break;
        }
        layers.push(bg);
      }
    }
    if (!opaque) {
      unknownBackground += 1;
      continue;
    }
    const background = layers.reduceRight((under, top) => over(top, under), opaque);
    const foreground = fg[3] < 1 ? over(fg, background) : fg;
    const size = Number.parseFloat(style.fontSize);
    const bold = Number(style.fontWeight) >= 700 || style.fontWeight === "bold";
    const large = size >= 24 || (bold && size >= 18.66);
    const required = large ? 3 : 4.5;
    const ratio = contrastRatio(foreground, background);
    if (ratio < required) {
      const rgb = (c: Rgba) => `rgb(${c.slice(0, 3).map(Math.round).join(", ")})`;
      findings.push({ target: describe(element), ratio, required, foreground: rgb(foreground), background: rgb(background) });
    }
  }
  return { findings, unknownBackground };
};

const targetText = (target: unknown): string => (Array.isArray(target) ? target.map(targetText).join(" > ") : String(target));

let queue: Promise<unknown> = Promise.resolve();

/** axe-core refuses to run twice at once, so calls wait for each other. */
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
};

export const auditSnippet = async (html: string): Promise<AgentResult> => {
  if (typeof html !== "string" || html.trim().length === 0) {
    return { ok: false, reason: "Send the HTML snippet to check.", coverageNote: AUTOMATION_CEILING };
  }
  if (html.length > MAX_SNIPPET_CHARS) return { ok: false, reason: SNIPPET_TOO_LONG, coverageNote: AUTOMATION_CEILING };
  if (typeof DOMParser === "undefined" || typeof document === "undefined") {
    return { ok: false, reason: SNIPPET_AUDIT_UNAVAILABLE, coverageNote: AUTOMATION_CEILING };
  }
  const { root, removed, inlineFocusOverrides } = sanitiseSnippet(html);
  return serial(async () => {
    const { default: axe } = await import("axe-core");
    // A shadow root keeps the host page's styles off the snippet; "all: initial" on the
    // host stops inherited colours and fonts from reaching it too.
    const host = document.createElement("div");
    host.setAttribute("data-snippet-audit", "");
    host.style.all = "initial";
    host.style.position = "absolute";
    host.style.left = "-100000px";
    host.style.top = "0";
    host.style.width = "1024px";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.append(...[...root.childNodes].map((node) => document.importNode(node, true)));
    document.body.append(host);
    try {
      const result = await axe.run(host, { runOnly: { type: "tag", values: AXE_TAGS }, resultTypes: ["violations", "incomplete"] });
      const contrast = staticContrast(shadow, window);
      const axeFoundContrast = result.violations.some((v) => v.id === "color-contrast");
      const violations = result.violations.map((v) => ({
        id: v.id,
        impact: v.impact ?? null,
        help: v.help,
        wcag: wcagCriteria(v.tags),
        count: v.nodes.length,
        targets: v.nodes.slice(0, MAX_TARGETS).map((n) => short(targetText(n.target))),
      }));
      if (contrast.findings.length > 0 && !axeFoundContrast) {
        violations.push({
          id: "text-contrast",
          impact: "serious",
          help: "Text colour against the background the snippet sets must reach 4.5:1, or 3:1 for large text.",
          wcag: ["1.4.3"],
          count: contrast.findings.length,
          targets: contrast.findings.slice(0, MAX_TARGETS).map((f) => `${f.target}: ${f.ratio.toFixed(2)}:1, needs ${f.required}:1`),
        });
      }
      return {
        ok: true,
        engine: `axe-core ${axe.version}`,
        violations,
        contrast: contrast.findings,
        needsReview: [
          ...result.incomplete.map((v) => v.id),
          ...(contrast.unknownBackground > 0 ? [`text-contrast: ${contrast.unknownBackground} text elements have no background in the snippet`] : []),
        ],
        inlineFocusOverrides,
        removedForSafety: removed,
        limits: SNIPPET_AUDIT_LIMITS,
        coverageNote: AUTOMATION_CEILING,
      };
    } finally {
      host.remove();
    }
  });
};
