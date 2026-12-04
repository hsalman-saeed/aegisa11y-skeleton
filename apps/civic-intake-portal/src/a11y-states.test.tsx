// @vitest-environment jsdom
/**
 * The 15 core civic screen states, each rendered and checked with axe-core.
 * Automated checks cover about 50–60% of accessibility requirements;
 * manual testing is still needed.
 */
import { STORAGE_KEYS, createDraftStorage, isDemoId, type StorageLike } from "@aegis/a11y-core";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import type { ReportState } from "./state/report-machine";
import { EMPTY_ANSWERS } from "./state/validation";

class MemoryStorage implements StorageLike {
  protected readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

/** Storage that refuses to save submitted reports, as a full or blocked store would. */
class ReportsBlockedStorage extends MemoryStorage {
  override setItem(key: string, value: string): void {
    if (key === STORAGE_KEYS.civicReports) {
      const error = new Error("blocked");
      error.name = "SecurityError";
      throw error;
    }
    super.setItem(key, value);
  }
}

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const expectNoAxeViolations = async (): Promise<void> => {
  const results = await axe.run(document.documentElement, { runOnly: { type: "tag", values: AXE_TAGS } });
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary).toEqual([]);
};

const setNarrow = (narrow: boolean): void => {
  window.matchMedia = ((query: string) => ({
    matches: narrow && query.includes("max-width: 599px"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};

const start = (path: string, storage: StorageLike = new MemoryStorage()) => {
  const user = userEvent.setup();
  render(<App storage={createDraftStorage(storage)} initialPath={path} idSeed={11} today={() => "2026-12-05"} />);
  return { user, storage };
};

const completeStep1 = async (user: UserEvent): Promise<void> => {
  await user.selectOptions(screen.getByLabelText("What kind of request is this?"), "issue");
  await user.selectOptions(screen.getByLabelText("Category"), "pothole");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Where is it and how serious is it?" });
};

const completeStep2 = async (user: UserEvent, severity = "high"): Promise<void> => {
  await user.type(screen.getByLabelText("Where is it?"), "Outside 4 Mill Lane");
  await user.selectOptions(screen.getByLabelText("Neighbourhood"), "brookfield");
  await user.selectOptions(screen.getByLabelText("How serious is it?"), severity);
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Tell us more about it" });
};

const completeStep3 = async (user: UserEvent): Promise<void> => {
  await user.type(screen.getByLabelText("Describe the problem"), "A deep hole by the kerb that cyclists swerve around.");
  await user.type(screen.getByLabelText("Email address (optional)"), "sam@example.com");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { level: 1, name: "Check your answers before sending" });
};

beforeEach(() => {
  // Mirrors <html lang="en-GB"> in index.html.
  document.documentElement.lang = "en-GB";
  setNarrow(false);
  document.title = "";
});
afterEach(cleanup);

describe("civic portal core states", () => {
  it("1. home page", async () => {
    start("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Report a street problem or apply for a permit");
    expect(screen.getByText("Demo service with made-up data. Do not enter real personal information.")).toBeTruthy();
    expect(document.title).toContain("Northvale City Services (demo)");
    await expectNoAxeViolations();
  });

  it("2. step 1, empty", async () => {
    start("/report");
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    expect(screen.getByLabelText<HTMLSelectElement>("Category").value).toBe("");
    await expectNoAxeViolations();
  });

  it("3. step 1 failed, error summary focused", async () => {
    const { user } = start("/report");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    const summary = screen.getByRole("region", { name: "There is a problem" });
    expect(document.activeElement).toBe(summary);
    expect(within(summary).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["#request-type", "#category"]);
    expect(document.title.startsWith("Error: ")).toBe(true);
    await expectNoAxeViolations();
  });

  it("4. step 2 with the urgent hazard notice", async () => {
    const { user } = start("/report");
    await completeStep1(user);
    await user.selectOptions(screen.getByLabelText("How serious is it?"), "urgent-hazard");
    expect(within(screen.getByRole("main")).getByText(/If someone is in danger now, contact your local emergency services/)).toBeTruthy();
    expect(screen.getByText("Urgent hazard:")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("5. step 3 with description and email", async () => {
    const { user } = start("/report");
    await completeStep1(user);
    await completeStep2(user);
    await user.type(screen.getByLabelText("Describe the problem"), "Deep hole by the kerb.");
    await user.type(screen.getByLabelText("Email address (optional)"), "sam@example.com");
    expect(screen.getByText("22 of 1,000 characters")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("6. step 2 with draft restored", async () => {
    const storage = new MemoryStorage();
    const draft: ReportState = {
      phase: "TypeSelected",
      step: 2,
      answers: { ...EMPTY_ANSWERS, requestType: "issue", categoryId: "graffiti" },
      trackingId: null,
    };
    createDraftStorage(storage).write(STORAGE_KEYS.civicDraft, draft);
    start("/report", storage);
    expect(screen.getByText("Draft restored:")).toBeTruthy();
    expect(within(screen.getByRole("main")).getByText(/Your saved progress has been restored\./)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Where is it and how serious is it?");
    await expectNoAxeViolations();
  });

  it("7. check answers with department and priority", async () => {
    const { user } = start("/report");
    await completeStep1(user);
    await completeStep2(user);
    await completeStep3(user);
    expect(screen.getByText("Roads and Footpaths team")).toBeTruthy();
    expect(screen.getAllByText("High").length).toBeGreaterThan(0);
    await expectNoAxeViolations();
  });

  it("8. confirmation, saved on this device", async () => {
    const { user, storage } = start("/report");
    await completeStep1(user);
    await completeStep2(user);
    await completeStep3(user);
    await user.click(screen.getByRole("button", { name: "Send report" }));
    await screen.findByRole("heading", { level: 1, name: "Report received" });
    const id = document.querySelector(".civic-confirmation__id")?.textContent ?? "";
    expect(isDemoId(id)).toBe(true);
    expect(id.startsWith("DEMO-CIV-")).toBe(true);
    expect(screen.getByText("Saved on this device only. Nothing was sent anywhere.")).toBeTruthy();
    expect(storage.getItem(STORAGE_KEYS.civicDraft)).toBeNull();
    await expectNoAxeViolations();
  });

  it("9. confirmation, not saved on this device", async () => {
    const { user } = start("/report", new ReportsBlockedStorage());
    await completeStep1(user);
    await completeStep2(user);
    await completeStep3(user);
    await user.click(screen.getByRole("button", { name: "Send report" }));
    await screen.findByRole("heading", { level: 1, name: "Report received" });
    expect(screen.getByText("Not saved on this device:")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("10. status board, default", async () => {
    start("/status");
    expect(screen.getByText("Showing all 12 reports")).toBeTruthy();
    expect(screen.getAllByRole("row")).toHaveLength(13);
    await expectNoAxeViolations();
  });

  it("11. status board, filtered with an announced count", async () => {
    const { user } = start("/status");
    await user.selectOptions(screen.getByLabelText("Neighbourhood"), "brookfield");
    expect(within(screen.getByRole("main")).getByText("Showing 2 of 12 reports")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("announcer-polite").textContent?.trim()).toBe("Showing 2 of 12 reports"));
    await expectNoAxeViolations();
  });

  it("12. status board, empty state", async () => {
    const { user } = start("/status");
    await user.type(screen.getByLabelText("Search"), "nothing matches this");
    expect(screen.getAllByText("No reports match these filters.").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { level: 2, name: "No matching reports" })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    await expectNoAxeViolations();
  });

  it("13. status board, narrow stacked list", async () => {
    setNarrow(true);
    start("/status");
    expect(screen.queryByRole("table")).toBeNull();
    const list = screen.getByRole("list", { name: "Showing all 12 reports" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(12);
    await expectNoAxeViolations();
  });

  it("14. not found", async () => {
    start("/no-such-page");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Page not found");
    expect(document.title).toBe("Page not found – Northvale City Services (demo)");
    await expectNoAxeViolations();
  });

  it("15. developer view on, audit drawer on the status board", async () => {
    const storage = new MemoryStorage();
    createDraftStorage(storage).write(STORAGE_KEYS.civicPrefs, { developerView: true, reducedMotion: false });
    start("/status", storage);
    const drawer = await screen.findByRole("complementary", { name: "Developer view: Public status board" });
    expect(within(drawer).getByText(/Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed\./)).toBeTruthy();
    expect(within(drawer).getByRole("heading", { name: "Built with Kiro" })).toBeTruthy();
    expect(drawer.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    await expectNoAxeViolations();
  });

  it("with the developer view off, no developer element is in the page", () => {
    start("/status");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.querySelector(".aegis-guide")).toBeNull();
    expect(document.querySelector(".aegis-dev-drawer")).toBeNull();
  });
});
