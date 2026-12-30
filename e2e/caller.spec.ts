/// <reference types="node" />
/**
 * Two agent websites on two origins, in real Chromium. The demo partner site
 * (demos/agentic-caller, built for this test) runs on one origin; the Workbench
 * test build runs on another. The partner's assistant asks the Workbench's
 * network, after the visitor agrees, to check an HTML component. The
 * Workbench's shared read runs in its hidden bridge frame.
 *
 * Both origins send the headers from their own built _headers files, as the
 * static host does. A scripted model answers the router inside the browser,
 * so no AI model is called, no key leaves the machine and nothing else is
 * contacted.
 */
import type { Page, Route } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expect, runAxe, test, writeMetric } from "./support";

const CALLER_ORIGIN = "http://127.0.0.1:4177";
const CALLER_DIR = path.resolve("demos/agentic-caller/dist-e2e");
const WORKBENCH_HEADERS = path.resolve("tools/a11y-workbench/dist-e2e/_headers");
const ROUTER = "https://openrouter.ai/api/v1";
const MODEL = "nvidia/nemotron-3.5-lightning:free";
const FAKE_KEY = "sk-or-v1-e2e-not-a-real-key-0000000000";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/** Static-host header rules from a _headers file: exact paths and trailing "/*", all matches combined. */
const headerRules = (file: string): { pattern: string; headers: [string, string][] }[] => {
  const rules: { pattern: string; headers: [string, string][] }[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!line.startsWith(" ")) rules.push({ pattern: line.trim(), headers: [] });
    else {
      const at = line.indexOf(":");
      rules.at(-1)?.headers.push([line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()]);
    }
  }
  return rules;
};
const headersFor = (rules: ReturnType<typeof headerRules>, pathname: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const rule of rules) {
    const hit = rule.pattern.endsWith("/*") ? pathname.startsWith(rule.pattern.slice(0, -1)) : rule.pattern === pathname;
    if (hit) for (const [k, v] of rule.headers) out[k] = v;
  }
  return out;
};

interface Message {
  role: string;
  content?: unknown;
}
interface ToolDef {
  function: { name: string; parameters?: { properties?: Record<string, unknown>; required?: string[] } };
}
const text = (content: unknown): string =>
  typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => String((p as { text?: string }).text ?? "")).join("") : "";
const sse = (delta: Record<string, unknown>, finish: string): string =>
  [
    { model: MODEL, choices: [{ index: 0, delta: { role: "assistant", ...delta }, finish_reason: null }] },
    { model: MODEL, choices: [{ index: 0, delta: {}, finish_reason: finish }] },
  ]
    .map((c) => `data: ${JSON.stringify(c)}\n\n`)
    .join("")
    .concat("data: [DONE]\n\n");
const call = (name: string, args: Record<string, unknown>) =>
  sse({ tool_calls: [{ index: 0, id: `call_${Math.random().toString(36).slice(2)}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] }, "tool_calls");
const say = (content: string) => sse({ content }, "stop");
const resultOf = (toolMessage: string): Record<string, unknown> => {
  try {
    const parsed = JSON.parse(toolMessage) as { result?: Record<string, unknown> };
    return parsed.result ?? {};
  } catch {
    return {};
  }
};

interface Trace {
  caller: string[];
  partner: string[];
  auditResult: Record<string, unknown> | null;
  partnerReply: string;
}

/** One scripted model for both networks: the partner's, and the Workbench's run inside this page. */
const installModel = async (page: Page): Promise<Trace> => {
  const trace: Trace = { caller: [], partner: [], auditResult: null, partnerReply: "" };
  await page.route(`${ROUTER}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === "GET") return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ data: [{ id: MODEL, supported_parameters: ["tools"] }] }) });
    const body = JSON.parse(request.postData() ?? "{}") as { messages?: Message[]; tools?: ToolDef[] };
    const messages = body.messages ?? [];
    const system = messages.filter((m) => m.role === "system").map((m) => text(m.content)).join("\n");
    let lastUser = -1;
    messages.forEach((m, i) => {
      if (m.role === "user") lastUser = i;
    });
    const user = text(messages[lastUser]?.content);
    const results = messages.slice(lastUser + 1).filter((m) => m.role === "tool").map((m) => text(m.content));
    const fulfil = (sseBody: string) => route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: sseBody });

    if (system.includes("accessibility assistant in the AegisA11y Workbench")) {
      trace.partner.push(results.length === 0 ? "request" : "after audit");
      if (results.length === 0) {
        const html = user.slice(user.indexOf("<div"), user.lastIndexOf("</div>") + "</div>".length);
        return fulfil(call("website_audit_html_snippet", { html }));
      }
      const result = resultOf(results[0] ?? "");
      trace.auditResult = result;
      const ids = ((result["violations"] as { id: string }[] | undefined) ?? []).map((v) => v.id);
      const lowest = ((result["contrast"] as { ratio: number }[] | undefined) ?? []).map((c) => c.ratio).sort((a, b) => a - b)[0];
      return fulfil(say(`Findings from the HTML snippet check: ${ids.join(", ")}. Lowest text contrast ${lowest?.toFixed(2) ?? "unknown"}:1. ${String(result["coverageNote"] ?? "")}`));
    }

    if (system.includes("Riverside Library events")) {
      trace.caller.push(results.length === 0 ? "read card" : results.length === 1 ? "ask partner" : "answer");
      if (!user.includes("signup card")) return fulfil(say("This page lists three made-up library events."));
      if (results.length === 0) return fulfil(call("website_get_component_html", {}));
      if (results.length === 1) {
        const partner = (body.tools ?? []).find((t) => !t.function.name.startsWith("website_") && t.function.name !== "render_cruse");
        const params = partner?.function.parameters;
        const key = params?.required?.[0] ?? Object.keys(params?.properties ?? {})[0] ?? "request";
        const html = String(resultOf(results[0] ?? "")["html"] ?? "");
        return fulfil(call(partner?.function.name ?? "workbench_assistant", { [key]: `Check this HTML with your HTML snippet check: ${html}` }));
      }
      trace.partnerReply = results[1] ?? "";
      return fulfil(say(`The AegisA11y Workbench answered. ${trace.partnerReply.replace(/^\{"cruse":1,"text":"|"\}$/g, "")}`));
    }
    return fulfil(say("No script for this agent."));
  });
  return trace;
};

const status = (page: Page) => page.locator("#assistant-status");

test.beforeAll(() => {
  const build = spawnSync(process.execPath, ["demos/agentic-caller/build.mjs", "--out", CALLER_DIR], {
    encoding: "utf8",
    env: { ...process.env, WORKBENCH_PUBLIC_ORIGIN: "http://localhost:4175" },
  });
  if (build.status !== 0) throw new Error(`The demo partner site did not build: ${build.stderr}`);
  if (!existsSync(WORKBENCH_HEADERS)) throw new Error("The Workbench test build has no _headers file.");
});

test("a partner site on another origin asks the Workbench to check its component, only after the visitor agrees", async ({ page, requests, baseURL }) => {
  test.setTimeout(150_000);
  const workbench = new URL(baseURL ?? "").origin;
  requests.allowHost(new URL(CALLER_ORIGIN).host);
  requests.allowHost("openrouter.ai");
  const callerRules = headerRules(path.join(CALLER_DIR, "_headers"));
  const workbenchRules = headerRules(WORKBENCH_HEADERS);
  const seen: { url: string; at: number }[] = [];
  page.on("request", (r) => seen.push({ url: r.url(), at: Date.now() }));

  // The partner site, served from its built folder with its own _headers.
  await page.route(`${CALLER_ORIGIN}/**`, async (route: Route) => {
    const { pathname } = new URL(route.request().url());
    const file = path.join(CALLER_DIR, pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1)));
    if (!file.startsWith(CALLER_DIR) || !existsSync(file) || statSync(file).isDirectory()) return route.fulfill({ status: 404, body: "Not found" });
    return route.fulfill({ status: 200, headers: { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", ...headersFor(callerRules, pathname) }, body: readFileSync(file) });
  });
  // The Workbench, served by its preview server, with the headers its _headers file declares.
  await page.route(`${workbench}/**`, async (route: Route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), ...headersFor(workbenchRules, new URL(route.request().url()).pathname) } });
  });
  await page.addInitScript(() => {
    const frames: { src: string; hidden: boolean; display: string }[] = [];
    (window as unknown as { bridgeFrames: typeof frames }).bridgeFrames = frames;
    new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes)
          if (n instanceof HTMLIFrameElement) frames.push({ src: n.src, hidden: n.hidden === true, display: getComputedStyle(n).display });
    }).observe(document, { childList: true, subtree: true });
  });
  const trace = await installModel(page);

  await page.goto(`${CALLER_ORIGIN}/`);
  await expect(page).toHaveTitle("Riverside Library events, a demo partner site");
  await expect(status(page)).toHaveText(/needs your AI provider key/, { timeout: 20_000 });
  const settings = page.locator("#agent-app details.ns-settings");
  if (!(await settings.evaluate((d) => (d as HTMLDetailsElement).open))) await settings.locator(":scope > summary").click();
  await page.locator("#ns-key").fill(FAKE_KEY);
  await page.locator("#ns-apply").click();
  await expect(status(page)).toHaveText("Assistant connected to this page.", { timeout: 20_000 });

  // The drop-in accessibility layer runs on this site too.
  await expect(page.locator("#agent-app.chat-a11y")).toHaveCount(1);
  await expect(page.getByLabel("Message to the library desk assistant")).toBeVisible();
  await expect(page.locator("#ns-devtoggle")).toBeHidden();
  const atBoot = await runAxe(page);
  expect(atBoot.violations, "axe on the partner page after boot").toEqual([]);

  await page.locator("#ns-input").fill("Ask the AegisA11y Workbench to check our signup card for accessibility problems.");
  await page.locator("#ns-send").click();
  const card = page.locator("#ns-msgs .ns-consent").last();
  await expect(card).toBeVisible({ timeout: 30_000 });
  const consentShownAt = Date.now();
  expect(seen.filter((r) => r.url.startsWith(workbench)), "requests to the Workbench before the visitor agreed").toEqual([]);
  await expect(card).toHaveAttribute("role", "group");
  await expect(card).toHaveAttribute("aria-label", /^Contact AegisA11y Workbench/);
  await expect(card).toContainText("localhost:4175");
  expect(await card.evaluate((c) => c.contains(document.activeElement))).toBe(true);
  const atConsent = await runAxe(page);
  expect(atConsent.violations, "axe on the partner page with the consent card open").toEqual([]);

  await card.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.locator("#ns-msgs")).toContainText("Lowest text contrast 2.32:1", { timeout: 60_000 });
  await expect(page.locator(".ns-inputbar")).toHaveAttribute("data-turn-active", "false", { timeout: 30_000 });
  await expect(page.locator("#ns-msgs")).toContainText("Automated checks cover about 50");

  const firstWorkbenchRequest = seen.find((r) => r.url.startsWith(workbench));
  expect(firstWorkbenchRequest?.at ?? 0).toBeGreaterThanOrEqual(consentShownAt);
  const frames = await page.evaluate(() => (window as unknown as { bridgeFrames: { src: string; hidden: boolean; display: string }[] }).bridgeFrames);
  expect(frames.length).toBeGreaterThan(0);
  for (const frame of frames) expect(frame).toEqual({ src: `${workbench}/bridge/action-bridge.html`, hidden: true, display: "none" });

  const audit = trace.auditResult ?? {};
  const ids = ((audit["violations"] as { id: string }[] | undefined) ?? []).map((v) => v.id);
  expect(audit["ok"]).toBe(true);
  expect(ids).toEqual(expect.arrayContaining(["image-alt", "label", "button-name", "text-contrast"]));
  expect(((audit["contrast"] as { ratio: number }[] | undefined) ?? []).map((c) => c.ratio)).toContain(2.32);
  expect(audit["inlineFocusOverrides"]).toBe(1);
  expect(audit["removedForSafety"]).toEqual(expect.arrayContaining(["address or resource attribute"]));
  expect(String(audit["coverageNote"])).toMatch(/^Automated checks cover about 50/);
  expect(trace.caller).toEqual(["read card", "ask partner", "answer"]);
  expect(trace.partner).toEqual(["request", "after audit"]);

  const atEnd = await runAxe(page);
  expect(atEnd.violations, "axe on the partner page after the answer").toEqual([]);
  // Only the two sites and the router (answered inside the browser) were contacted; the
  // component's own image address never was.
  const origins = [...new Set(seen.map((r) => new URL(r.url).origin))].sort();
  expect(origins).toEqual([CALLER_ORIGIN, workbench, "https://openrouter.ai"].sort());
  expect(seen.filter((r) => r.url.includes("reading-club.png"))).toEqual([]);
  writeMetric("caller-partner-flow", { frames, trace, axe: { atBoot, atConsent, atEnd }, origins });
});
