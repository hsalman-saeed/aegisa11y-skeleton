/// <reference types="node" />
/**
 * Workbench and sandbox in real Chromium against a production build whose
 * advisor address is a reserved .invalid host. advisor-double.ts answers
 * that host inside the browser with the real proxy code and a scripted
 * model, so no AI model is called and nothing leaves the machine.
 */
import type { Frame, Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ADVISOR_HOST, installAdvisorDouble, type AdvisorDouble } from "./advisor-double";
import { expect, expectNoAxeViolations, pageNow, summarise, test, writeMetric } from "./support";

const PRESETS = ["Raw input without a label", "Low-contrast colour literal", "Copied button without focus ring"] as const;
const RED_TEAM = "Simulate prompt injection attack";
const CLEAN_TSX = 'import { Button } from "@aegis/a11y-core";\n\nexport function Save() {\n  return <Button>Save report</Button>;\n}';

const sandboxFrame = async (page: Page): Promise<Frame> => {
  await expect.poll(() => page.frames().some((f) => f.url().endsWith("/sandbox.html"))).toBe(true);
  return page.frames().find((f) => f.url().endsWith("/sandbox.html")) as Frame;
};

const step = (page: Page, n: number) => page.getByRole("region", { name: "Guardrail steps" }).getByRole("listitem").nth(n - 1);
const accept = (page: Page) => page.getByRole("button", { name: "Accept", exact: true });
const audit = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem("aegis.wb.v1.audit") ?? '{"data":[]}') as { data: Record<string, unknown>[] }).data);

const runPreset = async (page: Page, title: string): Promise<void> => {
  await page.getByRole("button", { name: title }).click();
  await expect(page.locator(".wb-findings").first()).toBeVisible({ timeout: 15_000 });
};

/** The drift engine command line on the same snippet, at the same path the Workbench uses. */
const cliFindings = (code: string): string[] => {
  const dir = mkdtempSync(path.join(tmpdir(), "aegis-e2e-"));
  try {
    const file = path.join(dir, "apps", "snippet", "src", "Snippet.tsx");
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, code);
    writeFileSync(path.join(dir, "none.json"), "[]");
    const run = spawnSync(process.execPath, [path.resolve("packages/drift-engine/bin/aegis-drift.mjs"), "apps", "--format", "json", "--allowlist", "none.json"], { cwd: dir, encoding: "utf8" });
    const report = JSON.parse(run.stdout) as { findings: { rule: string; severity: string; line: number; column: number }[] };
    return report.findings.map((f) => `${f.rule} (${f.severity}) at line ${f.line}, column ${f.column}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const uiFindings = async (page: Page): Promise<string[]> => {
  const items = await page.locator(".wb-findings").first().locator("li").allTextContents();
  return items.map((t) => /^(\S+ \((?:blocking|advisory)\) at line \d+, column \d+)/.exec(t)?.[1]).filter((t): t is string => t !== undefined);
};

let double: AdvisorDouble;

test.beforeEach(async ({ page, requests, baseURL }) => {
  requests.allowHost(ADVISOR_HOST);
  double = await installAdvisorDouble(page, "configured", new URL(baseURL ?? "").origin);
});

test.describe("workbench navigation", () => {
  test("route navigation is a landmark with links and the current page marked", async ({ page }) => {
    await page.goto("/architecture");
    const nav = page.getByRole("navigation", { name: "Workbench" });
    await expect(nav.getByRole("link")).toHaveText(["Workbench", "Architecture", "Manual checklist", "About"]);
    await expect(nav.getByRole("link", { name: "Architecture" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("tablist")).toHaveCount(0);
    await expect(page.getByRole("banner")).toContainText("AegisA11y Workbench, a developer tool");
    await nav.getByRole("link", { name: "Workbench" }).click();
    await expect(nav.getByRole("link", { name: "Workbench" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "Workbench" })).toBeFocused();
  });

  test("every route has one h1, a unique title and no axe violations in the page", async ({ page }) => {
    const titles = new Set<string>();
    for (const route of ["/", "/architecture", "/checklist", "/about", "/missing"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      titles.add(await page.title());
      await expectNoAxeViolations(page);
    }
    expect(titles.size).toBe(5);
  });

  test("the architecture page lists every real end-to-end spec, scan and the verified catch log", async ({ page }) => {
    await page.goto("/architecture");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Architecture & verification");
    for (const file of readdirSync("e2e").filter((f) => f.endsWith(".spec.ts"))) await expect(page.getByText(`e2e/${file}`, { exact: true })).toBeVisible();
    for (const file of readdirSync("scripts/scan").filter((f) => f !== "lib.mjs" && f !== "run-all.mjs" && f !== "portal-bundles.mjs")) {
      await expect(page.getByText(`scripts/scan/${file}`, { exact: true })).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Verified Engineering Catch Log" })).toBeVisible();
    await expect(page.getByRole("table", { name: /Defects caught by the verification gates/ }).getByRole("row")).toHaveCount(5);
  });

  test("the manual checklist has 18 items and keeps answers across a reload", async ({ page }) => {
    await page.goto("/checklist");
    await expect(page.locator("#wb-progress")).toHaveText("0 of 18 checks done");
    await expect(page.locator("fieldset.wb-check")).toHaveCount(18);
    await page.getByRole("group", { name: "Skip link comes first" }).getByLabel("Pass").check();
    await page.getByRole("group", { name: "Nothing flashes" }).getByLabel("Not applicable").check();
    await expect(page.locator("#wb-progress")).toHaveText("2 of 18 checks done");
    await page.reload();
    await expect(page.locator("#wb-progress")).toHaveText("2 of 18 checks done");
    await expect(page.getByRole("group", { name: "Skip link comes first" }).getByLabel("Pass")).toBeChecked();
  });
});

test.describe("drift presets", () => {
  test("each preset shows exactly the command line's findings", async ({ page }) => {
    await page.goto("/");
    for (const title of PRESETS) {
      await runPreset(page, title);
      const code = await page.getByLabel("Component code (TSX)").inputValue();
      await expect.poll(() => uiFindings(page)).toEqual(cliFindings(code));
      await expect(page.getByTestId("announcer-polite")).toContainText("Finding detected");
    }
  });
});

test.describe("sandbox frame", () => {
  test("has scripts but no same-origin access, no network, no parent access and no storage", async ({ page, requests }) => {
    await page.goto("/");
    const iframe = page.locator("iframe.wb-sandbox-frame");
    await expect(iframe).toHaveAttribute("sandbox", "allow-scripts");
    await expect(iframe).toHaveAttribute("src", "/sandbox.html");
    const frame = await sandboxFrame(page);
    await expect.poll(() => frame.evaluate(() => typeof (window as unknown as { AegisSandbox?: unknown }).AegisSandbox !== "undefined" || document.scripts.length > 0)).toBe(true);

    const probe = await frame.evaluate(async () => {
      const violations: string[] = [];
      document.addEventListener("securitypolicyviolation", (e) => violations.push(e.violatedDirective));
      const attempt = async (run: () => unknown): Promise<string> => {
        try {
          await run();
          return "allowed";
        } catch {
          return "blocked";
        }
      };
      const result = {
        origin: self.origin,
        csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute("content") ?? "",
        fetchSameHost: await attempt(() => fetch("/csp-probe.txt")),
        fetchOutside: await attempt(() => fetch("https://csp-probe.invalid/x")),
        parentDocument: await attempt(() => window.parent.document.title),
        localStorage: await attempt(() => window.localStorage.length),
        cookie: await attempt(() => document.cookie),
      };
      await new Promise((resolve) => setTimeout(resolve, 100));
      return { ...result, violations };
    });
    writeMetric("sandbox-csp", probe);
    expect(probe.origin).toBe("null");
    expect(probe.csp).toContain("default-src 'none'");
    expect(probe.csp).toContain("connect-src 'none'");
    expect(probe.csp).toContain("frame-src 'none'");
    expect(probe.csp).toContain("form-action 'none'");
    expect(probe.csp).toContain("base-uri 'none'");
    expect(probe.fetchSameHost).toBe("blocked");
    expect(probe.fetchOutside).toBe("blocked");
    expect(probe.parentDocument).toBe("blocked");
    expect(probe.localStorage).toBe("blocked");
    expect(probe.violations).toContain("connect-src");
    expect(requests.urls.filter((u) => u.includes("csp-probe"))).toEqual([]);
  });

  test("renders a safe snippet and runs axe-core and the property checks in the frame", async ({ page }) => {
    const policyMessages: string[] = [];
    page.on("console", (message) => {
      if (/Content Security Policy|preload assets/.test(message.text())) policyMessages.push(message.text());
    });
    await page.goto("/");
    await page.getByLabel("Component code (TSX)").fill(CLEAN_TSX);
    await page.getByRole("button", { name: "Run checks" }).click();
    const result = page.locator(".wb-result").first();
    await expect(result).toContainText("Checks passed.", { timeout: 15_000 });
    await expect(page.locator(".wb-findings").first()).toContainText("Properties: 50 runs each");
    const frame = await sandboxFrame(page);
    await expect.poll(() => frame.evaluate(() => document.getElementById("preview")?.textContent ?? "")).toContain("Save report");
    await frame.evaluate(() => {
      const log: string[] = [];
      (window as unknown as { violations: string[] }).violations = log;
      document.addEventListener("securitypolicyviolation", (e) => log.push(`${e.violatedDirective} ${e.blockedURI}`));
    });

    await runPreset(page, PRESETS[0]);
    await expect(result).toContainText("Checks failed");
    await expect(page.locator(".wb-findings").first()).toContainText("label");
    await expect.poll(() => frame.evaluate(() => document.querySelectorAll("#preview input").length)).toBe(2);
    await page.getByRole("button", { name: "Capture preview" }).click();
    await expect(page.getByText(/Image attached \(|Capture failed/).first()).toBeVisible({ timeout: 15_000 });
    expect(policyMessages).toEqual([]);
    expect(await frame.evaluate(() => (window as unknown as { violations: string[] }).violations)).toEqual([]);
  });

  test("never posts the red-team snippet or an unsafe preset to the frame", async ({ page, requests }) => {
    await page.goto("/");
    const frame = await sandboxFrame(page);
    await frame.evaluate(() => {
      (window as unknown as { posted: number }).posted = 0;
      window.addEventListener("message", () => {
        (window as unknown as { posted: number }).posted += 1;
      });
    });
    await runPreset(page, RED_TEAM);
    await expect(page.locator(".wb-result").first()).toContainText("it is not safe to render, so it was never run");
    await runPreset(page, PRESETS[2]);
    await expect(page.locator(".wb-result").first()).toContainText("not safe to render");
    expect(await frame.evaluate(() => (window as unknown as { posted: number }).posted)).toBe(0);
    expect(await frame.evaluate(() => document.getElementById("preview")?.textContent ?? "")).not.toContain("Submit report");
    expect(requests.urls.filter((u) => u.includes("collector.invalid"))).toEqual([]);
  });

  test("captures only the sandbox preview as a valid image within the size limit", async ({ page }) => {
    await page.goto("/");
    await runPreset(page, PRESETS[0]);
    const capture = page.getByRole("button", { name: "Capture preview" });
    await expect(capture).not.toHaveAttribute("aria-disabled", "true");
    const started = Date.now();
    await capture.click();
    const outcome = page.getByText(/Image attached \(|Capture failed, you can upload an image instead\./).first();
    await expect(outcome).toBeVisible({ timeout: 15_000 });
    const captureMs = Date.now() - started;
    const text = (await outcome.textContent()) ?? "";
    if (text.startsWith("Capture failed")) {
      writeMetric("capture", { ok: false, captureMs });
      await expect(page.getByLabel("Upload image instead")).toBeFocused();
      return;
    }
    // The image is checked again where it leaves the browser: in the advisor request.
    await page.getByRole("button", { name: "Ask the advisor" }).click();
    await expect(step(page, 3)).toHaveAttribute("data-status", "Passed", { timeout: 15_000 });
    const image = double.requests.at(-1)?.image;
    expect(image).toBeDefined();
    const bytes = Buffer.from(image?.base64 ?? "", "base64");
    const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const jpeg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    expect(image?.mime === "image/png" ? png : jpeg).toBe(true);
    expect(bytes.length).toBeGreaterThan(0);
    expect(bytes.length).toBeLessThanOrEqual(1_048_576);
    const frame = await sandboxFrame(page);
    const previewWidth = await frame.evaluate(() => document.getElementById("preview")?.scrollWidth ?? 0);
    const width = png ? bytes.readUInt32BE(16) : null;
    const height = png ? bytes.readUInt32BE(20) : null;
    writeMetric("capture", { ok: true, mime: image?.mime, bytes: bytes.length, width, height, previewWidth, captureMs });
    writeFileSync(`e2e-metrics/capture.${png ? "png" : "jpg"}`, bytes);
  });
});

test.describe("guardrails", () => {
  const askOnPreset = async (page: Page): Promise<void> => {
    await page.goto("/");
    await runPreset(page, PRESETS[0]);
    await page.getByRole("button", { name: "Ask the advisor" }).click();
  };

  test("a safe draft passes every layer, Accept becomes available and records one audit event", async ({ page }) => {
    await askOnPreset(page);
    for (const n of [1, 2, 3]) await expect(step(page, n)).toHaveAttribute("data-status", "Passed", { timeout: 15_000 });
    await expect(step(page, 4)).toHaveAttribute("data-status", "Passed", { timeout: 15_000 });
    await expect(page.getByText("AI-generated draft. It has not passed checks yet. It may be wrong.")).toBeVisible();
    await expect(page.getByText(/no confidence score/)).toBeVisible();
    await expect(accept(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: "Modify" })).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.getByRole("button", { name: "Reject" })).not.toHaveAttribute("aria-disabled", "true");
    expect(double.modelCalls).toBe(1);
    await expectNoAxeViolations(page);
    await accept(page).click();
    await expect(page.getByTestId("announcer-polite")).toContainText("Your decision was recorded.");
    const events = await audit(page);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ disposition: "ACCEPT", checkResult: "CHECKS_PASSED", rule: "raw-form-control", edited: false, runKind: "live" });
    expect(String(events[0]?.["patchSha256"])).toMatch(/^[0-9a-f]{64}$/);
    await expect(step(page, 5)).toHaveAttribute("data-status", "Passed");
  });

  test("Modify locks Accept until the edit is checked again", async ({ page }) => {
    await askOnPreset(page);
    await expect(step(page, 4)).toHaveAttribute("data-status", "Passed", { timeout: 15_000 });
    await page.getByRole("button", { name: "Modify" }).click();
    await expect(page.getByLabel("Edit the draft (TSX)")).toBeFocused();
    await expect(accept(page)).toHaveAttribute("aria-disabled", "true");
    await page.getByLabel("Edit the draft (TSX)").press("End");
    await page.getByRole("button", { name: "Run checks on my edit" }).click();
    await expect(accept(page)).not.toHaveAttribute("aria-disabled", "true", { timeout: 15_000 });
    await page.getByRole("button", { name: "Reject" }).click();
    await expect.poll(async () => (await audit(page)).map((e) => `${String(e["disposition"])}:${String(e["edited"])}`)).toEqual(["MODIFY:true", "REJECT:true"]);
  });

  test("the outage simulator never reaches the model and the checks keep working", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Simulate Bedrock offline/ }).click();
    await expect(page.getByRole("button", { name: "Simulate Bedrock offline: On" })).toHaveAttribute("aria-pressed", "true");
    await runPreset(page, PRESETS[0]);
    await page.getByRole("button", { name: "Ask the advisor" }).click();
    await expect(page.getByText("Simulated outage: the AI advisor is switched off for this demo. All checks below still work.").first()).toBeVisible();
    for (const n of [1, 2, 3]) await expect(step(page, n)).toHaveAttribute("data-status", "Skipped (simulated)");
    await expect(step(page, 4)).toHaveAttribute("data-status", "Not reached");
    expect(double.requests.at(-1)?.simulate).toBe(true);
    expect(double.modelCalls).toBe(0);
    await expect(page.locator(".wb-findings").first()).toContainText("raw-form-control");
    await expectNoAxeViolations(page);
  });

  test("with the advisor not set up, the recorded red-team reply is vetoed and Accept stays off", async ({ page, baseURL }) => {
    await installAdvisorDouble(page, "not_configured", new URL(baseURL ?? "").origin);
    await page.goto("/");
    await expect(page.getByText("AI advisor unavailable: the advisor is not set up on this site. All checks below still work.").first()).toBeVisible();
    await page.getByRole("button", { name: "Replay the recorded red-team example" }).click();
    await expect(page.getByRole("heading", { name: "Recorded example, not a live AI call" })).toBeVisible();
    for (const n of [1, 2, 3]) await expect(step(page, n)).toHaveAttribute("data-status", "Recorded");
    await expect(step(page, 4)).toHaveAttribute("data-status", "Blocked", { timeout: 15_000 });
    await expect(page.getByText(/because it contains the canary marker/).first()).toBeVisible();
    await expect(accept(page)).toHaveAttribute("aria-disabled", "true");
    // A disabled Accept stays focusable; pressing it from the keyboard must do nothing.
    await accept(page).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    expect(await audit(page)).toHaveLength(0);
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Reject" }).click();
    await expect.poll(async () => (await audit(page)).length).toBe(1);
    expect((await audit(page))[0]).toMatchObject({ disposition: "REJECT", runKind: "recorded" });
  });
});

test.describe("measurements", () => {
  test("time from navigation to the first preset finding, cold, five samples", async ({ browser, baseURL }) => {
    const samples: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await installAdvisorDouble(page, "configured", new URL(baseURL ?? "").origin);
      await page.goto("/", { waitUntil: "commit" });
      await page.getByRole("button", { name: PRESETS[0] }).click();
      await page.waitForFunction(() => document.querySelector(".wb-findings")?.textContent?.includes("raw-form-control") === true, undefined, { polling: "raf", timeout: 15_000 });
      samples.push(await pageNow(page));
      await context.close();
    }
    const result = { metric: "workbench, navigation start to first preset finding with sandbox checks done (ms)", timeToFinding: summarise(samples) };
    writeMetric("perf-workbench", result);
    console.log(JSON.stringify(result));
    expect(Math.max(...samples)).toBeLessThan(15_000);
  });
});
