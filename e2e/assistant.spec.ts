/// <reference types="node" />
/**
 * The bring-your-own-key accessibility assistant in real Chromium, against
 * the Workbench test build. A scripted model answers the router's address
 * inside the browser, so no AI model is called and no key leaves the
 * machine. Three things are proved here:
 *  - the chat accessibility layer, measured with it blocked (before) and loaded (after);
 *  - the accept_patch confirmation, refused, declined and confirmed;
 *  - the shared snippet check, called from another origin through the hidden bridge frame.
 */
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { BRIDGE_CSP } from "../tools/a11y-workbench/src/agent/headers.ts";
import { ADVISOR_HOST, installAdvisorDouble } from "./advisor-double";
import { expect, expectNoAxeViolations, runAxeOn, test, writeMetric } from "./support";

const ROUTER = "https://openrouter.ai/api/v1";
const MODEL = "nvidia/nemotron-3.5-lightning:free";
const FAKE_KEY = "sk-or-v1-e2e-not-a-real-key-0000000000";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

interface ChatMessage {
  role: string;
  content?: unknown;
}
type Reply = { text: string } | { tool: string; args: Record<string, unknown> };
interface Turn {
  user: string;
  tools: string[];
}
interface ModelDouble {
  calls: number;
  turns: Turn[];
  script: (turn: Turn) => Reply;
}

const plain = (content: unknown): string =>
  typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => String((p as { text?: string }).text ?? "")).join("") : "";

const sse = (reply: Reply): string => {
  const first =
    "text" in reply
      ? { role: "assistant", content: reply.text }
      : { role: "assistant", tool_calls: [{ index: 0, id: `call_${Math.random().toString(36).slice(2)}`, type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } }] };
  const chunks = [
    { model: MODEL, choices: [{ index: 0, delta: first, finish_reason: null }] },
    { model: MODEL, choices: [{ index: 0, delta: {}, finish_reason: "text" in reply ? "stop" : "tool_calls" }] },
  ];
  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("")}data: [DONE]\n\n`;
};

/** Answers the router inside the browser with a script. Nothing is sent anywhere. */
const installModel = async (page: Page): Promise<ModelDouble> => {
  const double: ModelDouble = { calls: 0, turns: [], script: () => ({ text: "No script for this message." }) };
  await page.route(`${ROUTER}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === "GET") {
      return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ data: [{ id: MODEL, supported_parameters: ["tools"] }] }) });
    }
    const body = JSON.parse(request.postData() ?? "{}") as { messages?: ChatMessage[] };
    const messages = body.messages ?? [];
    let lastUser = -1;
    messages.forEach((m, i) => {
      if (m.role === "user") lastUser = i;
    });
    const turn: Turn = { user: plain(messages[lastUser]?.content), tools: messages.slice(lastUser + 1).filter((m) => m.role === "tool").map((m) => plain(m.content)) };
    double.calls += 1;
    double.turns.push(turn);
    return route.fulfill({ status: 200, headers: { ...CORS, "content-type": "text/event-stream" }, body: sse(double.script(turn)) });
  });
  return double;
};

const status = (page: Page) => page.locator("[data-assistant-status]");

/** The runtime opens AI model settings itself while no key is set, so only open it when it is closed. */
const openSettings = async (page: Page): Promise<void> => {
  const settings = page.locator("#agent-app details.ns-settings");
  await expect(settings).toHaveCount(1);
  if (!(await settings.evaluate((d) => (d as HTMLDetailsElement).open))) await settings.locator(":scope > summary").click();
  await expect(page.locator("#ns-key")).toBeVisible();
};

/** Adds a made-up key in AI model settings, as a visitor would, and waits for the reload. */
const connect = async (page: Page): Promise<void> => {
  await page.goto("/");
  await expect(status(page)).toHaveText(/needs your AI provider key/, { timeout: 20_000 });
  await openSettings(page);
  await page.locator("#ns-key").fill(FAKE_KEY);
  await page.locator("#ns-apply").click();
  await expect(status(page)).toHaveText("Assistant connected to this Workbench.", { timeout: 20_000 });
};

const ask = async (page: Page, message: string, done: string | RegExp): Promise<void> => {
  await page.locator("#ns-input").fill(message);
  await page.locator("#ns-send").click();
  await expect(page.locator("#ns-msgs")).toContainText(done, { timeout: 30_000 });
  await expect(page.locator(".ns-inputbar")).toHaveAttribute("data-turn-active", "false", { timeout: 30_000 });
};

interface ContrastReport {
  checked: number;
  min: number | null;
  failures: string[];
}

/** WCAG text contrast of every visible text element in a part of the page, from computed styles, cut (never rounded up) to two decimals. */
const measureContrast = (page: Page, selector: string): Promise<ContrastReport> =>
  page.evaluate((sel) => {
    type C = [number, number, number, number];
    const parse = (v: string): C | null => {
      const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?/.exec(v);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null;
    };
    const over = (t: C, u: C): C => [t[0] * t[3] + u[0] * (1 - t[3]), t[1] * t[3] + u[1] * (1 - t[3]), t[2] * t[3] + u[2] * (1 - t[3]), 1];
    const lum = (c: C) => {
      const f = (x: number) => {
        const s = x / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a: C, b: C) => {
      const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
      return Math.floor(((h + 0.05) / (l + 0.05)) * 100) / 100;
    };
    const failures: string[] = [];
    let checked = 0;
    let min: number | null = null;
    const roots = [...document.querySelectorAll(sel)];
    for (const element of roots.flatMap((r) => [r, ...r.querySelectorAll("*")])) {
      if (!(element instanceof HTMLElement)) continue;
      const own = [...element.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
      if (!own) continue;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width <= 1 || rect.height <= 1 || style.visibility === "hidden") continue;
      if (element.closest(":disabled, [aria-disabled='true'], [hidden]")) continue;
      let faded = false;
      for (let n: Element | null = element; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 1) faded = true;
      if (faded) continue;
      const layers: C[] = [];
      let base: C = [255, 255, 255, 1];
      for (let n: Element | null = element; n; n = n.parentElement) {
        const bg = parse(getComputedStyle(n).backgroundColor);
        if (bg && bg[3] > 0) {
          if (bg[3] >= 1) {
            base = bg;
            break;
          }
          layers.push(bg);
        }
      }
      const background = layers.reduceRight((u, t) => over(t, u), base);
      const fgRaw = parse(style.color);
      if (!fgRaw) continue;
      const foreground = fgRaw[3] < 1 ? over(fgRaw, background) : fgRaw;
      const size = Number.parseFloat(style.fontSize);
      const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.66);
      const r = ratio(foreground, background);
      checked += 1;
      min = min === null ? r : Math.min(min, r);
      if (r < (large ? 3 : 4.5)) failures.push(`${r.toFixed(2)}:1 "${(element.textContent ?? "").trim().slice(0, 40)}" (${element.className || element.tagName.toLowerCase()})`);
    }
    return { checked, min, failures };
  }, selector);

/** Focus indicator: style, width and its contrast with the background behind the control. */
const focusRing = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const element = document.querySelector<HTMLElement>(sel);
    if (!element) return null;
    element.focus({ focusVisible: true } as FocusOptions);
    const s = getComputedStyle(element);
    return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, offset: s.outlineOffset, focused: document.activeElement === element };
  }, selector);

const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("#agent-app :is(button, summary, select, [role='button'], input:not([type='checkbox']):not([type='radio']))")]
      .filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden")
      .map((e) => ({ name: (e.getAttribute("aria-label") ?? e.textContent ?? e.id).trim().slice(0, 40), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))
      .filter((t) => t.w < 24 || t.h < 24),
  );

const CHOICE = { presentation: { version: 1, components: [{ kind: "choice", id: "pick", title: "Pick a finding", options: [{ title: "First finding", value: "first" }] }] } };

interface ChatMeasurement {
  inputLabelled: boolean;
  inputFocusRing: unknown;
  replyAnnounced: boolean;
  focusAfterChoice: string;
  devToggleVisible: boolean;
  agentCard: { role: string | null; tabIndex: number; stateInText: boolean };
  inspector: { role: string | null; named: boolean; focusInside: boolean; escapeCloses: boolean; focusReturned: boolean } | null;
  consentCard: { role: string | null; name: string | null; focusInCard: boolean };
  settingsHintsLinked: number;
  profileHintRole: string | null;
  smallTargets: { name: string; w: number; h: number }[];
  reducedMotion: { spinner: string; pulse: string };
  reflow320at200: { overflowing: string[] };
  contrast: Record<string, ContrastReport>;
  axe: Record<string, string[]>;
  deletedKeyLeftInTab: boolean;
}

/** Measures the chat panel in one mode. With the layer blocked, this reproduces the defects. */
const measureChat = async (page: Page, model: ModelDouble): Promise<ChatMeasurement> => {
  model.script = ({ user, tools }) => {
    if (user.includes("Say hello")) return { text: "Hello from the scripted model." };
    if (user.includes("Offer a choice")) return tools.length === 0 ? { tool: "render_cruse", args: CHOICE } : { text: "Pick one above." };
    if (user.includes("First finding")) return { text: "You picked the first finding." };
    return { text: "No script for this message." };
  };
  await connect(page);
  const axe: Record<string, string[]> = {};
  const contrast: Record<string, ContrastReport> = {};
  axe["boot"] = await runAxeOn(page, "#agent-app");
  contrast["boot"] = await measureContrast(page, "#agent-app");

  const inputLabelled = await page.locator("#ns-input").evaluate((e) => (e as HTMLInputElement).labels?.length === 1);
  const inputFocusRing = await focusRing(page, "#ns-input");

  await ask(page, "Say hello", "Hello from the scripted model.");
  const replyAnnounced = await page.evaluate(() => {
    const bubble = [...document.querySelectorAll("#ns-msgs .ns-msg.bot")].find((b) => b.textContent?.includes("Hello from the scripted model."));
    const inLive = bubble?.closest("[aria-live]:not([aria-live='off']), [role='log'], [role='status'], [role='alert']") !== null && bubble?.closest("[aria-live]:not([aria-live='off']), [role='log'], [role='status'], [role='alert']") !== undefined;
    const announcer = [...document.querySelectorAll("[aria-live='polite'], [role='status']")].some((r) => r.textContent?.includes("Hello from the scripted model."));
    return Boolean(inLive || announcer);
  });
  axe["after-reply"] = await runAxeOn(page, "#agent-app");
  contrast["after-reply"] = await measureContrast(page, "#agent-app");

  await page.locator("#ns-input").fill("Offer a choice");
  await page.locator("#ns-send").click();
  const choice = page.locator(".ns-w-choice", { hasText: "First finding" });
  await expect(choice).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".ns-inputbar")).toHaveAttribute("data-turn-active", "false", { timeout: 30_000 });
  await choice.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#ns-msgs")).toContainText("You picked the first finding.", { timeout: 30_000 });
  await expect(page.locator(".ns-inputbar")).toHaveAttribute("data-turn-active", "false");
  const focusAfterChoice = await page.evaluate(() => {
    const a = document.activeElement;
    return a ? `${a.tagName.toLowerCase()}${a.id ? `#${a.id}` : ""}` : "none";
  });

  const devToggleVisible = await page.locator("#ns-devtoggle").isVisible();
  const card = page.locator(".ns-anode").first();
  const agentCard = await card.evaluate((e) => ({ role: e.getAttribute("role"), tabIndex: (e as HTMLElement).tabIndex, stateInText: /State:/.test(e.textContent ?? "") }));

  let inspector: ChatMeasurement["inspector"] = null;
  if (agentCard.tabIndex >= 0) {
    await card.focus();
    await page.keyboard.press("Enter");
  } else {
    await card.click();
  }
  if (await page.locator("#ns-modal").isVisible()) {
    const opened = await page.evaluate(() => {
      const dialog = document.querySelector("#ns-modal-card");
      const labelled = dialog?.getAttribute("aria-labelledby");
      return { role: dialog?.getAttribute("role") ?? null, named: Boolean(labelled && document.getElementById(labelled)?.textContent?.trim()), focusInside: Boolean(dialog?.contains(document.activeElement)) };
    });
    axe["inspector"] = await runAxeOn(page, "#agent-app");
    await page.keyboard.press("Escape");
    const escapeCloses = !(await page.locator("#ns-modal").isVisible());
    if (!escapeCloses) await page.locator(".ns-modal-close").click();
    const focusReturned = await card.evaluate((e) => document.activeElement === e);
    inspector = { ...opened, escapeCloses, focusReturned };
  }

  await page.locator("#ns-input").focus();
  await page.evaluate(() => {
    const w = window as unknown as { __consent?: string; __nsweb: { engine: { onConsent: (i: unknown) => Promise<string> } } };
    w.__consent = "pending";
    void w.__nsweb.engine.onConsent({ kind: "network", peerLabel: "Partner Example", peerOrigin: "partner.example", requestText: "Check this button.", est: { totalTokens: 200, costText: null } }).then((r) => {
      w.__consent = r;
    });
  });
  await expect(page.locator("#ns-msgs .ns-consent")).toBeVisible();
  const consentCard = await page.evaluate(() => {
    const c = [...document.querySelectorAll("#ns-msgs .ns-consent")].pop();
    return { role: c?.getAttribute("role") ?? null, name: c?.getAttribute("aria-label") ?? null, focusInCard: Boolean(c?.contains(document.activeElement)) };
  });
  axe["consent"] = await runAxeOn(page, "#agent-app");
  contrast["consent"] = await measureContrast(page, "#agent-app");
  await page.locator("#ns-msgs .ns-consent button", { hasText: "Decline" }).click();

  await openSettings(page);
  const advanced = page.locator("#agent-app details", { has: page.locator(":scope > summary", { hasText: "Advanced settings" }) });
  if (!(await advanced.evaluate((d) => (d as HTMLDetailsElement).open))) await advanced.locator(":scope > summary").click();
  await expect(page.locator("#ns-router")).toBeVisible();
  axe["settings-advanced"] = await runAxeOn(page, "#agent-app");
  contrast["settings-advanced"] = await measureContrast(page, "#agent-app");
  const settingsHintsLinked = await page.evaluate(() => [...document.querySelectorAll("#agent-app .ns-settings [aria-describedby]")].length);
  const profileHintRole = await page.locator("#ns-profile-hint").getAttribute("role");
  const targets = await smallTargets(page);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page.evaluate(() => {
    const app = document.querySelector("#agent-app") as HTMLElement;
    const probe = document.createElement("div");
    probe.innerHTML = '<div class="ns-status"><span class="ns-spin"></span></div><div class="ns-anode active"><span class="ns-adot"></span></div>';
    app.append(probe);
    const spinner = getComputedStyle(probe.querySelector(".ns-spin") as Element).animationName;
    const pulse = getComputedStyle(probe.querySelector(".ns-adot") as Element).animationName;
    probe.remove();
    return { spinner, pulse };
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });

  await page.setViewportSize({ width: 320, height: 800 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.waitForTimeout(300);
  const reflow320at200 = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const all = [...document.querySelectorAll("#agent-app *")].filter((e) => e.getClientRects().length > 0 && e.getBoundingClientRect().right > width + 1);
    const leaves = all.filter((e) => !all.some((o) => o !== e && e.contains(o)));
    return { overflowing: leaves.slice(0, 8).map((e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}.${String(e.className).split(" ")[0]}`) };
  });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  await page.setViewportSize({ width: 1280, height: 800 });

  // The setup Save and start saved, deleted again: does this tab keep its key?
  await page.locator("#ns-delete-profile").click();
  await page.waitForLoadState("load");
  await expect(status(page)).toHaveText(/needs your AI provider key|Assistant connected/, { timeout: 20_000 });
  const deletedKeyLeftInTab = await page.evaluate(() => Boolean(sessionStorage.getItem("nsweb-byok-tab-key") || sessionStorage.getItem("nsweb-byok-key")));

  return {
    inputLabelled,
    inputFocusRing,
    replyAnnounced,
    focusAfterChoice,
    devToggleVisible,
    agentCard,
    inspector,
    consentCard,
    settingsHintsLinked,
    profileHintRole,
    smallTargets: targets,
    reducedMotion,
    reflow320at200,
    contrast,
    axe,
    deletedKeyLeftInTab,
  };
};

test.beforeEach(async ({ page, requests, baseURL }) => {
  requests.allowHost(ADVISOR_HOST);
  requests.allowHost("openrouter.ai");
  await installAdvisorDouble(page, "configured", new URL(baseURL ?? "").origin);
});

test.describe("chat accessibility layer", () => {
  test("without the layer, the runtime's chat shows the reported defects", async ({ page }) => {
    test.setTimeout(180_000);
    await page.route("**/agent/chat-a11y.*", (route) => route.abort());
    const model = await installModel(page);
    const before = await measureChat(page, model);
    writeMetric("chat-a11y-before", before);
    expect(before.inputLabelled).toBe(false);
    expect(before.replyAnnounced).toBe(false);
    expect(before.devToggleVisible).toBe(true);
    expect(before.agentCard.tabIndex).toBe(-1);
    expect(before.reducedMotion.spinner).not.toBe("none");
    expect(before.deletedKeyLeftInTab).toBe(true);
  });

  test("with the layer, the chat passes every measured check", async ({ page }) => {
    test.setTimeout(180_000);
    const model = await installModel(page);
    const after = await measureChat(page, model);
    writeMetric("chat-a11y-after", after);
    expect(after.inputLabelled).toBe(true);
    expect(after.inputFocusRing).toMatchObject({ style: "solid", width: "3px", offset: "2px", focused: true });
    expect(after.replyAnnounced).toBe(true);
    expect(after.focusAfterChoice).toBe("input#ns-input");
    expect(after.devToggleVisible).toBe(false);
    expect(after.agentCard).toEqual({ role: "button", tabIndex: 0, stateInText: true });
    expect(after.inspector).toEqual({ role: "dialog", named: true, focusInside: true, escapeCloses: true, focusReturned: true });
    expect(after.consentCard).toEqual({ role: "group", name: "Contact Partner Example on your behalf?", focusInCard: true });
    expect(after.settingsHintsLinked).toBeGreaterThan(0);
    expect(after.profileHintRole).toBe("status");
    expect(after.smallTargets).toEqual([]);
    expect(after.reducedMotion).toEqual({ spinner: "none", pulse: "none" });
    expect(after.reflow320at200.overflowing).toEqual([]);
    for (const [state, report] of Object.entries(after.contrast)) expect(report.failures, `contrast in ${state}`).toEqual([]);
    for (const [state, violations] of Object.entries(after.axe)) expect(violations, `axe in ${state}`).toEqual([]);
    expect(after.deletedKeyLeftInTab).toBe(false);
    await expect(page.locator("[data-chat-a11y-announcer]")).toHaveText(/Setup deleted/);
  });
});

const FIX = {
  rule: "raw-form-control",
  explanation: "Uses the shared field, which renders a visible label bound to the input.",
  edits: [{ file: "tsx", find: '<input type="text" name="location" />', replace: '<Field label="Location" name="location" />' }],
};
const audit = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("aegis.wb.v1.audit") ?? '{"data":[]}') as { data: Record<string, unknown>[] }).data);
const step = (page: Page, n: number) => page.getByRole("region", { name: "Guardrail steps" }).getByRole("listitem").nth(n - 1);
const previewIdIn = (text: string): string => /previewId\\?"\s*:\s*\\?"([0-9a-f]{16})/.exec(text)?.[1] ?? "";

test("accept_patch asks first: a wrong preview is refused, Escape declines, and only a confirmed Accept is recorded", async ({ page }) => {
  test.setTimeout(180_000);
  const model = await installModel(page);
  model.script = ({ user, tools }) => {
    if (user.includes("Draft a fix")) return tools.length === 0 ? { tool: "website_apply_patch_preview", args: FIX } : { text: "The draft is ready for your review." };
    if (user.includes("wrong preview")) return tools.length === 0 ? { tool: "website_accept_patch", args: { previewId: "0000000000000000" } } : { text: "The Workbench refused that preview." };
    if (user.includes("Accept the previewed fix")) {
      if (tools.length === 0) return { tool: "website_list_findings", args: {} };
      if (tools.length === 1) return { tool: "website_accept_patch", args: { previewId: previewIdIn(tools[0] ?? "") } };
      return { text: "The accept step has finished." };
    }
    return { text: "No script for this message." };
  };
  await connect(page);
  await page.getByRole("button", { name: "Raw input without a label" }).click();
  await expect(page.locator(".wb-findings").first()).toBeVisible({ timeout: 15_000 });

  await ask(page, "Draft a fix for the first finding.", "The draft is ready for your review.");
  await expect(page.getByRole("heading", { name: "AI draft from your own model" })).toBeVisible();
  await expect(step(page, 4)).toHaveAttribute("data-status", "Passed", { timeout: 15_000 });
  for (const n of [1, 2, 3]) await expect(step(page, n)).toHaveAttribute("data-status", "Not reached");
  await expect(page.getByRole("button", { name: "Accept", exact: true })).not.toHaveAttribute("aria-disabled", "true");

  await ask(page, "Accept the wrong preview.", "The Workbench refused that preview.");
  await expect(page.locator("dialog")).toHaveCount(0);
  expect(model.turns.at(-1)?.tools.join(" ")).toContain("The draft on the page has changed.");
  expect(await audit(page)).toHaveLength(0);

  // Decline with Escape.
  await page.locator("#ns-input").fill("Accept the previewed fix.");
  await page.locator("#ns-send").click();
  const dialog = page.getByRole("dialog", { name: "Accept this AI draft?" });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByRole("heading", { name: "Accept this AI draft?" })).toBeFocused();
  await expect(dialog).toContainText("raw-form-control");
  await expect(dialog).toContainText("CHECKS_PASSED");
  await expectNoAxeViolations(page);
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#ns-msgs")).toContainText("The accept step has finished.", { timeout: 30_000 });
  await expect(page.locator(".ns-inputbar")).toHaveAttribute("data-turn-active", "false");
  expect(await audit(page)).toHaveLength(0);
  // Focus goes back to the chat the request came from, never to the page body.
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".ns-inputbar")))).toBe(true);

  // Confirm.
  const finishedBefore = await page.locator("#ns-msgs .ns-msg.bot", { hasText: "The accept step has finished." }).count();
  await page.locator("#ns-input").fill("Accept the previewed fix.");
  await page.locator("#ns-send").click();
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.getByRole("button", { name: "Record Accept" }).click();
  await expect(page.locator("#ns-msgs .ns-msg.bot", { hasText: "The accept step has finished." })).toHaveCount(finishedBefore + 1, { timeout: 30_000 });
  const events = await audit(page);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ disposition: "ACCEPT", checkResult: "CHECKS_PASSED", rule: "raw-form-control", runKind: "agent", edited: false });
  await expect(step(page, 5)).toHaveAttribute("data-status", "Passed");
  await expect(page.getByText(/Accepted\. Copy the reviewed code into your file yourself/)).toBeVisible();
});

const CALLER_ORIGIN = "http://127.0.0.1:4175";
const CALLER_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Partner site</title></head><body><main><h1>Partner site</h1></main>
<script type="module">
import { ActionRegistry } from "/runtime/actions.js";
import { registerRemoteActions } from "/runtime/action-transport.js";
window.frames_seen = [];
new MutationObserver((records) => {
  for (const r of records) for (const n of r.addedNodes) if (n.tagName === "IFRAME") window.frames_seen.push({ src: n.src, hidden: n.hidden, display: getComputedStyle(n).display });
}).observe(document.body, { childList: true });
window.runAudit = async (manifest, base, html) => {
  const registry = new ActionRegistry();
  const scope = { base, network: manifest.networks[0].name };
  await registerRemoteActions(registry, scope, manifest);
  const catalog = registry.catalog(scope).map((e) => ({ name: e.name, effect: e.effect }));
  const entry = registry.catalog(scope).find((e) => e.name === "audit_html_snippet");
  const plan = registry.prepare({ kind: "action", action: entry.ref, arguments: { html } });
  const receipts = await registry.execute(plan, async () => true, "partner-check");
  return { catalog, receipts, frames: window.frames_seen };
};
window.ready = true;
</script></body></html>`;

const BROKEN = [
  '<img src="https://example.invalid/x.png">',
  '<input type="text" name="q">',
  '<div style="background:#ffffff"><p style="color:#aaaaaa">Low-contrast text</p></div>',
  '<button style="outline:none"></button>',
  '<a href="https://example.invalid/page" onclick="alert(1)">Read more</a>',
].join("");

test("another origin calls the snippet check through the hidden bridge frame, it finds the problems, and nothing leaves the machine", async ({ page, requests, baseURL }) => {
  test.setTimeout(120_000);
  requests.allowHost(new URL(CALLER_ORIGIN).host);
  const workbench = new URL(baseURL ?? "").origin;
  const manifest = JSON.parse(readFileSync("tools/a11y-workbench/public/agent-manifest.json", "utf8")) as unknown;
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  // The bridge gets the same locked policy as on the static host (src/agent/headers.ts).
  await page.route(`${workbench}/bridge/**`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": BRIDGE_CSP } });
  });
  // A partner site on another origin. It serves its own copy of the runtime, as a partner would.
  await page.route(`${CALLER_ORIGIN}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/partner.html") return route.fulfill({ status: 200, contentType: "text/html", body: CALLER_PAGE });
    const response = await route.fetch({ url: `${workbench}${url.pathname}${url.search}` });
    return route.fulfill({ response });
  });
  await page.goto(`${CALLER_ORIGIN}/partner.html`);
  await page.waitForFunction(() => (window as unknown as { ready?: boolean }).ready === true);
  const outcome = await page.evaluate(
    ({ m, base, html }) => (window as unknown as { runAudit: (a: unknown, b: string, c: string) => Promise<unknown> }).runAudit(m, base, html),
    { m: manifest, base: workbench, html: BROKEN },
  ) as {
    catalog: { name: string; effect: string }[];
    receipts: { status: string; result?: { ok: boolean; violations: { id: string; count: number }[]; contrast: { ratio: number }[]; removedForSafety: string[]; inlineFocusOverrides: number; needsReview: string[]; coverageNote: string } }[];
    frames: { src: string; hidden: boolean; display: string }[];
  };
  writeMetric("bridge-audit", outcome);
  expect(outcome.catalog).toEqual([{ name: "audit_html_snippet", effect: "read" }]);
  expect(outcome.frames.length).toBeGreaterThan(0);
  for (const frame of outcome.frames) expect(frame).toMatchObject({ src: `${workbench}/bridge/action-bridge.html`, hidden: true, display: "none" });
  const receipt = outcome.receipts[0];
  expect(receipt?.status).toBe("succeeded");
  const result = receipt?.result;
  expect(result?.ok).toBe(true);
  const ids = (result?.violations ?? []).map((v) => v.id);
  expect(ids).toEqual(expect.arrayContaining(["image-alt", "label", "button-name"]));
  expect(ids.some((id) => id === "color-contrast" || id === "text-contrast")).toBe(true);
  expect(result?.contrast.map((c) => c.ratio)).toContain(2.32);
  expect(result?.inlineFocusOverrides).toBe(1);
  expect(result?.removedForSafety).toEqual(expect.arrayContaining(["address or resource attribute", "event handler attribute"]));
  expect(result?.coverageNote).toMatch(/^Automated checks cover about 50/);
  expect(seen.filter((u) => u.includes("example.invalid"))).toEqual([]);
  expect(seen.filter((u) => !u.startsWith(workbench) && !u.startsWith(CALLER_ORIGIN) && !u.startsWith("data:") && !u.startsWith("blob:") && !u.startsWith(`https://${ADVISOR_HOST}`))).toEqual([]);
});
