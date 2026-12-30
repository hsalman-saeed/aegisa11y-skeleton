/// <reference types="node" />
/**
 * Shared helpers for the real-browser tests: a request log that fails
 * the test on any request to another origin, axe-core run in the page
 * (real colour contrast, unlike jsdom), and a metrics writer.
 */
import { test as base, expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

export interface RequestLog {
  urls: string[];
  /** Hosts the test answers itself inside the browser; such requests never reach the network. */
  allowHost: (host: string) => void;
}

const isOwn = (url: string, base: string, allowed: ReadonlySet<string>): boolean => {
  if (url.startsWith("data:") || url.startsWith("blob:") || url === "about:blank" || url.startsWith("about:srcdoc")) return true;
  const parsed = new URL(url);
  return parsed.origin === new URL(base).origin || allowed.has(parsed.host);
};

/** Every test records all requests from the page and its frames and fails on any other origin. */
export const test = base.extend<{ requests: RequestLog }>({
  requests: [
    async ({ page, baseURL }, use) => {
      const urls: string[] = [];
      const allowed = new Set<string>();
      page.on("request", (request) => urls.push(request.url()));
      await use({ urls, allowHost: (host) => allowed.add(host) });
      const outside = urls.filter((url) => !isOwn(url, baseURL ?? "http://localhost", allowed));
      expect(outside, "requests to other origins").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export interface AxeOutcome {
  violations: string[];
  passes: number;
  incomplete: number;
}

/** Runs axe-core in the page itself, with the same rule tags as the unit tests. Cross-origin frames are skipped. */
export const runAxe = async (page: Page): Promise<AxeOutcome> => {
  await page.addScriptTag({ content: AXE_SOURCE });
  return page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: { run: (ctx: Document, opts: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[]; passes: unknown[]; incomplete: unknown[] }> } }).axe;
    const results = await axe.run(document, { runOnly: { type: "tag", values: tags }, iframes: false });
    return {
      violations: results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
      passes: results.passes.length,
      incomplete: results.incomplete.length,
    };
  }, AXE_TAGS);
};

/** Runs axe-core on one part of the page, such as the assistant's mount. */
export const runAxeOn = async (page: Page, selector: string): Promise<string[]> => {
  await page.addScriptTag({ content: AXE_SOURCE });
  return page.evaluate(
    async ({ tags, selector: sel }) => {
      const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; nodes: { target: unknown[] }[] }[] }> } }).axe;
      const results = await axe.run({ include: [sel] }, { runOnly: { type: "tag", values: tags }, iframes: false });
      return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(", ")}`);
    },
    { tags: AXE_TAGS, selector },
  );
};
export const expectNoAxeViolations = async (page: Page): Promise<void> => {
  expect((await runAxe(page)).violations).toEqual([]);
};

/** Milliseconds since navigation start, read inside the page. */
export const pageNow = (page: Page): Promise<number> => page.evaluate(() => performance.now());

export const writeMetric = (name: string, data: unknown): void => {
  mkdirSync("e2e-metrics", { recursive: true });
  writeFileSync(`e2e-metrics/${name}.json`, `${JSON.stringify(data, null, 2)}\n`);
};

export const summarise = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, values.length - 1));
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { samples: values.length, min: sorted[0] ?? 0, median: at(0.5), mean: Math.round(mean), sd: Math.round(sd), max: sorted[sorted.length - 1] ?? 0, raw: values.map(Math.round) };
};

/** Local storage keys of this origin with a prefix. */
export const storageKeys = (page: Page, prefix: string): Promise<string[]> =>
  page.evaluate((p) => Object.keys(localStorage).filter((k) => k.startsWith(p)), prefix);
