/**
 * Civic portal in real Chromium against the production build. Every test
 * also fails if the page requests anything from another origin.
 */
import { expect, expectNoAxeViolations, pageNow, runAxe, storageKeys, summarise, test, writeMetric } from "./support";

const DEMO_CIV = /^DEMO-CIV-[0-9A-HJKMNP-TV-Z]{4}$/;

const step1 = async (page: import("@playwright/test").Page): Promise<void> => {
  await page.getByLabel("What kind of request is this?").selectOption("issue");
  await page.getByLabel("Category").selectOption("pothole");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Where is it and how serious is it?" })).toBeVisible();
};

test.describe("civic portal", () => {
  test("the skip link is the first stop and moves focus to the main content", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Report a street problem or apply for a permit");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main-content");
    await expect(page.getByText("Demo service with made-up data. Do not enter real personal information.")).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("report wizard: error summary, urgent hazard notice, check answers and a demo tracking id", async ({ page }) => {
    await page.goto("/report");
    await expect(page.getByText("Step 1 of 4")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    const summary = page.getByRole("region", { name: "There is a problem" });
    await expect(summary).toBeFocused();
    await expect(page).toHaveTitle(/^Error: /);
    await expectNoAxeViolations(page);
    await summary.getByRole("link").first().click();
    await expect(page.locator("#request-type")).toBeFocused();

    await step1(page);
    await page.getByLabel("Where is it?").fill("Outside 4 Mill Lane");
    await page.getByLabel("Neighbourhood").selectOption("brookfield");
    await page.getByLabel("How serious is it?").selectOption("urgent-hazard");
    const notice = page.locator("#urgent-hazard-notice");
    await expect(notice).toContainText("Urgent hazard:");
    await expect(notice).toContainText("If someone is in danger now, contact your local emergency services.");
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Tell us more about it" })).toBeVisible();
    await page.getByLabel("Describe the problem").fill("A deep hole by the kerb that cyclists swerve around.");
    await expect(page.getByText("52 of 1,000 characters")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Check your answers before sending" })).toBeVisible();
    await expect(page.getByText("Roads and Footpaths team")).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Send report" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Report received" })).toBeVisible();
    const id = (await page.locator(".civic-confirmation__id").textContent())?.trim() ?? "";
    expect(id).toMatch(DEMO_CIV);
    await expect(page.getByText("Saved on this device only. Nothing was sent anywhere.")).toBeVisible();
    expect(await storageKeys(page, "aegis.civic.v1.draft")).toEqual([]);
    await expectNoAxeViolations(page);
  });

  test("status board filters with a count and stacks into a list below 600 px", async ({ page }) => {
    await page.goto("/status");
    await expect(page.getByText("Showing all 12 reports")).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("row")).toHaveCount(13);
    await page.getByLabel("Neighbourhood").selectOption("brookfield");
    await expect(page.getByRole("main").getByText("Showing 2 of 12 reports")).toBeVisible();
    await expect(page.getByTestId("announcer-polite")).toHaveText(/Showing 2 of 12 reports/);
    await expectNoAxeViolations(page);

    await page.setViewportSize({ width: 375, height: 800 });
    await expect(page.getByRole("table")).toHaveCount(0);
    const list = page.getByRole("list", { name: "Showing 2 of 12 reports" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });

  test("a saved draft is restored after a reload, and Clear my data removes it", async ({ page }) => {
    await page.goto("/report");
    await step1(page);
    await page.reload();
    await expect(page.getByText("Draft restored:")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Where is it and how serious is it?");
    expect(await storageKeys(page, "aegis.civic.v1.")).toContain("aegis.civic.v1.draft");

    const trigger = page.getByRole("button", { name: "Clear my data" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Clear your data on this device?" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expectNoAxeViolations(page);
    await dialog.getByRole("button", { name: "Yes, clear my data" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.getByTestId("announcer-polite")).toHaveText(/Your data on this device has been cleared\./);
    expect(await storageKeys(page, "aegis.civic.v1.")).toEqual([]);
  });

  test("the developer view loads only when switched on and runs the checks in the page", async ({ page, requests }) => {
    await page.goto("/status");
    await expect(page.getByRole("table")).toBeVisible();
    expect(requests.urls.filter((u) => /DeveloperLayer|axe-/.test(u))).toEqual([]);
    expect(await page.locator(".aegis-dev-drawer, .aegis-guide").count()).toBe(0);

    await page.getByRole("button", { name: "Developer view" }).click();
    const drawer = page.getByRole("complementary", { name: "Developer view: Public status board" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.");
    await expect(drawer.locator("svg.aegis-guide")).toHaveAttribute("aria-hidden", "true");
    expect(requests.urls.some((u) => /DeveloperLayer-/.test(u))).toBe(true);

    await drawer.getByRole("button", { name: "Run automated checks" }).click();
    await expect(drawer.getByText(/No violations found by axe-core|violation types found/)).toBeVisible({ timeout: 30_000 });
    await expect(drawer.getByText(/No violations found by axe-core/)).toBeVisible();
    expect(requests.urls.some((u) => /axe-/.test(u))).toBe(true);
  });

  test("not found page keeps a heading, a unique title and a way home", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
    await expect(page).toHaveTitle("Page not found – Northvale City Services (demo)");
    await expectNoAxeViolations(page);
  });

  test("measure: first render of the home page, cold, five samples", async ({ browser }) => {
    const samples: number[] = [];
    const domInteractive: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/", { waitUntil: "commit" });
      await page.waitForFunction(() => document.querySelector("#main-content h1") !== null, undefined, { polling: "raf" });
      samples.push(await pageNow(page));
      domInteractive.push(await page.evaluate(() => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).domInteractive));
      await context.close();
    }
    const result = { metric: "civic home, navigation start to React-rendered h1 (ms)", firstInteractive: summarise(samples), domInteractive: summarise(domInteractive) };
    writeMetric("perf-civic", result);
    console.log(JSON.stringify(result));
    expect(Math.max(...samples)).toBeLessThan(10_000);
  });

  test("records real-browser axe results for the record", async ({ page }) => {
    await page.goto("/");
    const outcome = await runAxe(page);
    writeMetric("axe-civic-home", outcome);
    expect(outcome.violations).toEqual([]);
  });
});
