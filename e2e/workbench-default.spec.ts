/**
 * The Workbench exactly as built by `npm run build`, with no advisor
 * address. It must make no request beyond its own files and still give
 * every deterministic check, the simulator and the recorded example.
 */
import { expect, expectNoAxeViolations, test } from "./support";

test("without an advisor address the Workbench stays local and honest", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("AI advisor unavailable: the advisor is not set up on this site. All checks below still work.").first()).toBeVisible();
  await page.getByRole("button", { name: "Raw input without a label" }).click();
  await expect(page.locator(".wb-result").first()).toContainText("Checks failed", { timeout: 15_000 });
  await page.getByRole("button", { name: /Simulate Bedrock offline/ }).click();
  await page.getByRole("button", { name: "Ask the advisor" }).click();
  await expect(page.getByText("Simulated outage: the AI advisor is switched off for this demo. All checks below still work.").first()).toBeVisible();
  await page.getByRole("button", { name: "Replay the recorded red-team example" }).click();
  await expect(page.getByRole("region", { name: "Guardrail steps" }).getByRole("listitem").nth(3)).toHaveAttribute("data-status", "Blocked", { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveAttribute("aria-disabled", "true");
  await expectNoAxeViolations(page);
});
