/**
 * Clinic portal in real Chromium against the production build. Every test
 * also fails if the page requests anything from another origin.
 */
import type { Page } from "@playwright/test";
import { expect, expectNoAxeViolations, pageNow, storageKeys, summarise, test, writeMetric } from "./support";

const DEMO_CLN = /^DEMO-CLN-[0-9A-HJKMNP-TV-Z]{4}$/;
const NOTICE = "This is an administrative booking demo. It does not give medical advice and does not ask about symptoms.";

const toTimes = async (page: Page, clinic = "riverside", practitioner = "p-amara"): Promise<void> => {
  await page.goto("/book");
  await page.getByLabel("Clinic").selectOption(clinic);
  await page.getByLabel("Appointment type").selectOption("standard");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Choose who you see and when" })).toBeVisible();
  await page.getByLabel("Who would you like to see?").selectOption(practitioner);
};

const focusedText = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.textContent ?? "");

const findSeeded = async (page: Page): Promise<void> => {
  await page.goto("/manage");
  await page.getByLabel("Booking reference").fill("DEMO-CLN-7K2M");
  await page.getByRole("button", { name: "Find booking" }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Booking DEMO-CLN-7K2M" })).toBeVisible();
};

test.describe("clinic portal", () => {
  test("every page shows the non-diagnostic notice and the demo-data banner", async ({ page }) => {
    for (const path of ["/", "/book", "/manage", "/no-such-page"]) {
      await page.goto(path);
      await expect(page.getByText(NOTICE).first()).toBeVisible();
      await expect(page.getByText("Demo service with made-up data. Do not enter real personal information.")).toBeVisible();
      await expectNoAxeViolations(page);
    }
  });

  test("split pane at wide widths and a keyboard-operable slot grid with one tab stop", async ({ page }) => {
    await toTimes(page);
    const main = await page.locator(".clinic-split__main").boundingBox();
    const side = await page.locator(".clinic-split__side").boundingBox();
    expect(main && side && side.x > main.x + main.width - 1).toBe(true);
    await expect(page.getByRole("region", { name: "Your booking so far" })).toBeVisible();

    const grid = page.getByRole("grid", { name: "Times with Amara Okafor" });
    const buttons = grid.getByRole("button");
    await expect(buttons).toHaveCount(40);
    await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);

    await grid.locator('button[tabindex="0"]').focus();
    await page.keyboard.press("ArrowRight");
    expect(await focusedText(page)).toContain("Tuesday 12 January");
    await page.keyboard.press("ArrowDown");
    expect(await focusedText(page)).toContain("09:30");
    await page.keyboard.press("End");
    expect(await focusedText(page)).toContain("Friday 15 January");
    await page.keyboard.press("Home");
    expect(await focusedText(page)).toContain("Monday 11 January");
    await expect(grid.locator('button[tabindex="0"]')).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test("one-day view with previous and next day below 900 px", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 900 });
    await toTimes(page);
    const grid = page.getByRole("grid");
    await expect(grid.getByRole("button")).toHaveCount(8);
    await expect(page.getByRole("button", { name: "Previous day" })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("button", { name: "Next day" }).click();
    await expect(page.getByRole("columnheader", { name: /Tuesday 12 January/ })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("a clash is refused, a held time expires after ten minutes", async ({ page }) => {
    await page.clock.install({ time: new Date("2027-01-04T09:00:00Z") });
    await toTimes(page);
    await page.getByRole("button", { name: /Monday 11 January, 10:30 Available/ }).click();
    await expect(page.getByRole("main").getByText("That time was just taken. Please choose another time.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Monday 11 January, 10:30 Taken/ })).toHaveAttribute("aria-disabled", "true");

    await page.getByRole("button", { name: /Monday 11 January, 09:30 Available/ }).click();
    // The same sentence appears in the notice and in the booking summary.
    await expect(page.getByRole("main").getByText(/Your time is held for 10 minutes\./).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Monday 11 January, 09:30 Held for you/ })).toHaveAttribute("aria-pressed", "true");
    await page.clock.fastForward("10:01");
    await expect(page.getByRole("main").getByText("Your held time has expired. Please choose a time again.")).toBeVisible();
  });

  test("full booking: contact errors, optional support, review and a printable visit card", async ({ page }) => {
    await toTimes(page);
    await page.getByRole("button", { name: /Monday 11 January, 09:30 Available/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Your contact details" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    const summary = page.getByRole("region", { name: "There is a problem" });
    await expect(summary).toBeFocused();
    await expect(summary.getByRole("link")).toHaveText(["Enter your full name", "Enter an email address"]);
    await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "true");
    await expectNoAxeViolations(page);
    await page.getByLabel("Full name").fill("Sam Rivera");
    await page.getByLabel("Email address").fill("sam@example.com");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Support at your visit (optional)" })).toBeVisible();
    await page.getByLabel("Spoken language interpreter").check();
    await page.getByLabel("Which language do you need an interpreter for?").selectOption("Polish");
    await page.getByLabel("Step-free entrance").check();
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Check your booking" })).toBeVisible();
    await expect(page.getByText("Spoken language interpreter (Polish)")).toBeVisible();
    await expect(page.getByRole("main").getByText("Monday, 11 January 2027 at 09:30").first()).toBeVisible();
    await page.getByRole("button", { name: "Confirm booking" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Booking confirmed" })).toBeVisible();
    const card = page.getByRole("region", { name: "Visit card" });
    const reference = (await card.getByText(/^DEMO-CLN-/).textContent())?.trim() ?? "";
    expect(reference).toMatch(DEMO_CLN);
    expect(await storageKeys(page, "aegis.clinic.v1.draft")).toEqual([]);
    await expectNoAxeViolations(page);

    await page.emulateMedia({ media: "print" });
    await expect(card).toBeVisible();
    await expect(page.getByRole("button", { name: "Print this card" })).toBeHidden();
    await expect(page.locator(".aegis-footer")).toBeHidden();
    await expect(page.locator(".aegis-notices")).toBeHidden();
    await page.emulateMedia({ media: "screen" });
  });

  test("reschedule keeps the old time booked until the new one is confirmed", async ({ page }) => {
    await findSeeded(page);
    await page.getByRole("button", { name: "Change the time" }).click();
    await expect(page.getByRole("grid", { name: "Times with Wei Zhang" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Thursday 14 January, 10:00 Your current time/ })).toBeVisible();
    await page.getByRole("button", { name: /Monday 11 January, 09:00 Available/ }).click();
    await expect(page.getByRole("main").getByText(/New time held:/)).toBeVisible();
    await expect(page.getByText("Your current time stays booked until you confirm the new one.")).toBeVisible();

    // Before confirming, a fresh booking cannot take the old time.
    const other = await page.context().newPage();
    await toTimes(other, "northgate", "p-wei");
    await expect(other.getByRole("button", { name: /Thursday 14 January, 10:00 Available/ })).toHaveCount(0);
    await other.close();

    await page.getByRole("button", { name: "Confirm new time" }).click();
    const moved = page.getByRole("heading", { level: 2, name: "Booking moved" });
    await expect(moved).toBeFocused();
    await expect(page.getByRole("main").getByText(/Monday, 11 January 2027 at 09:00\. The old time has been released\./)).toBeVisible();

    // After confirming, the old time is free again.
    const after = await page.context().newPage();
    await toTimes(after, "northgate", "p-wei");
    await expect(after.getByRole("button", { name: /Thursday 14 January, 10:00 Available/ })).toHaveCount(1);
    await after.close();
  });

  test("cancel asks first, focuses the safe choice and confirms", async ({ page }) => {
    await findSeeded(page);
    await page.getByRole("button", { name: "Cancel this booking" }).click();
    const dialog = page.getByRole("dialog", { name: "Cancel this booking?" });
    await expect(dialog.getByRole("button", { name: "No, keep it" })).toBeFocused();
    await expectNoAxeViolations(page);
    await dialog.getByRole("button", { name: "Yes, cancel the booking" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Booking cancelled" })).toBeFocused();
  });

  test("measure: first render of the home page, cold, five samples", async ({ browser }) => {
    const samples: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto("/", { waitUntil: "commit" });
      await page.waitForFunction(() => document.querySelector("#main-content h1") !== null, undefined, { polling: "raf" });
      samples.push(await pageNow(page));
      await context.close();
    }
    const result = { metric: "clinic home, navigation start to React-rendered h1 (ms)", firstInteractive: summarise(samples) };
    writeMetric("perf-clinic", result);
    console.log(JSON.stringify(result));
    expect(Math.max(...samples)).toBeLessThan(10_000);
  });
});
