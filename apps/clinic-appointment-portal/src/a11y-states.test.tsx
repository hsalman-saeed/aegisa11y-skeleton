// @vitest-environment jsdom
/// <reference types="node" />
/**
 * The 18 core clinic screen states, each rendered and checked with axe-core.
 * Automated checks cover about 50–60% of accessibility requirements;
 * manual testing is still needed.
 */
import { SLOT_HOLD_MS, STORAGE_KEYS, createDraftStorage, isDemoId, type StorageLike } from "@aegis/a11y-core";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { INITIAL_BOOKING, type BookingState } from "./state/booking-machine";

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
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

const NOW = Date.UTC(2027, 0, 4, 9, 0, 0);
const CONTACT = { fullName: "Sam Rivera", email: "sam@example.com", phone: "" };
/** Monday 11 January 09:30 with Amara Okafor: free in the fixtures and not a clash slot. */
const FREE_SLOT = "p-amara-2027-01-11-0930";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

const expectNoAxeViolations = async (): Promise<void> => {
  const results = await axe.run(document.documentElement, { runOnly: { type: "tag", values: AXE_TAGS } });
  const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary).toEqual([]);
};

const setNarrow = (narrow: boolean): void => {
  window.matchMedia = ((query: string) => ({
    matches: narrow && query.includes("max-width: 899px"),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};

const draftWith = (partial: Partial<BookingState>): MemoryStorage => {
  const storage = new MemoryStorage();
  const state: BookingState = {
    ...INITIAL_BOOKING,
    clinicId: "riverside",
    appointmentTypeId: "standard",
    practitionerId: "p-amara",
    ...partial,
  };
  createDraftStorage(storage).write(STORAGE_KEYS.clinicDraft, state);
  return storage;
};

const held = (extra: Partial<BookingState> = {}): MemoryStorage =>
  draftWith({ phase: "SlotHeld", hold: { slotId: FREE_SLOT, heldUntil: NOW + SLOT_HOLD_MS }, ...extra });

const start = (path: string, storage: StorageLike = new MemoryStorage()) => {
  const user = userEvent.setup();
  render(<App storage={createDraftStorage(storage)} initialPath={path} now={() => NOW} idSeed={5} />);
  return { user, storage };
};

const main = () => within(screen.getByRole("main"));

const findSeeded = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.type(screen.getByLabelText("Booking reference"), "DEMO-CLN-7K2M");
  await user.click(screen.getByRole("button", { name: "Find booking" }));
  await screen.findByRole("heading", { level: 2, name: "Booking DEMO-CLN-7K2M" });
};

beforeEach(() => {
  document.documentElement.lang = "en-GB";
  setNarrow(false);
  document.title = "";
});
afterEach(cleanup);

describe("clinic portal core states", () => {
  it("1. home page", async () => {
    start("/");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Book or change a clinic appointment");
    expect(screen.getByText("This is an administrative booking demo. It does not give medical advice and does not ask about symptoms.")).toBeTruthy();
    expect(screen.getByText("Demo service with made-up data. Do not enter real personal information.")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("2. clinic and appointment type, empty", async () => {
    start("/book");
    expect(screen.getByLabelText<HTMLSelectElement>("Clinic").value).toBe("");
    expect(screen.getByRole("region", { name: "Your booking so far" })).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("3. practitioner chosen, time grid", async () => {
    const { user } = start("/book");
    await user.selectOptions(screen.getByLabelText("Clinic"), "riverside");
    await user.selectOptions(screen.getByLabelText("Appointment type"), "standard");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { level: 1, name: "Choose who you see and when" });
    await user.selectOptions(screen.getByLabelText("Who would you like to see?"), "p-amara");
    const grid = screen.getByRole("grid", { name: "Times with Amara Okafor" });
    const buttons = within(grid).getAllByRole("button");
    expect(buttons).toHaveLength(40);
    expect(buttons.filter((b) => b.getAttribute("tabindex") === "0")).toHaveLength(1);
    await expectNoAxeViolations();
  });

  it("3b. the grid moves focus with arrow keys, Home and End", async () => {
    const { user } = start("/book/time", draftWith({}));
    const grid = screen.getByRole("grid");
    const first = within(grid).getAllByRole("button")[0] as HTMLElement;
    first.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement?.textContent).toContain("Tuesday 12 January");
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toContain("09:30");
    await user.keyboard("{End}");
    expect(document.activeElement?.textContent).toContain("Friday 15 January");
    await user.keyboard("{Home}");
    expect(document.activeElement?.textContent).toContain("Monday 11 January");
    const inTabOrder = within(grid).getAllByRole("button").filter((b) => b.getAttribute("tabindex") === "0");
    expect(inTabOrder).toEqual([document.activeElement]);
  });

  it("4. slot held for the configured time", async () => {
    const { user } = start("/book/time", draftWith({}));
    await user.click(screen.getByRole("button", { name: /Monday 11 January, 09:30 Available/ }));
    expect(main().getByText(/Your time is held for 10 minutes\./, { selector: ".aegis-notice__body p" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Monday 11 January, 09:30 Held for you/ }).getAttribute("aria-pressed")).toBe("true");
    await expectNoAxeViolations();
  });

  it("5. that time was just taken", async () => {
    const { user } = start("/book/time", draftWith({}));
    await user.click(screen.getByRole("button", { name: /Monday 11 January, 10:30 Available/ }));
    expect(main().getByText("That time was just taken. Please choose another time.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Monday 11 January, 10:30 Taken/ }).getAttribute("aria-disabled")).toBe("true");
    await expectNoAxeViolations();
  });

  it("6. held time has expired", async () => {
    start("/book/time", held({ hold: { slotId: FREE_SLOT, heldUntil: NOW - 1 } }));
    expect(main().getByText("Your held time has expired. Please choose a time again.")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("7. narrow one-day view with previous and next day", async () => {
    setNarrow(true);
    const { user } = start("/book/time", draftWith({}));
    expect(within(screen.getByRole("grid")).getAllByRole("button")).toHaveLength(8);
    const previous = screen.getByRole("button", { name: "Previous day" });
    expect(previous.getAttribute("aria-disabled")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(screen.getByRole("columnheader", { name: /Tuesday 12 January/ })).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("8. contact details failed, error summary focused", async () => {
    const { user } = start("/book/details", held());
    await user.click(screen.getByRole("button", { name: "Continue" }));
    const summary = screen.getByRole("region", { name: "There is a problem" });
    expect(document.activeElement).toBe(summary);
    expect(within(summary).getAllByRole("link").map((a) => a.textContent)).toEqual(["Enter your full name", "Enter an email address"]);
    expect(screen.getByLabelText("Full name").getAttribute("aria-invalid")).toBe("true");
    await expectNoAxeViolations();
  });

  it("9. access needs with interpreter and language", async () => {
    const { user } = start("/book/access", held({ phase: "DetailsEntered", contact: CONTACT }));
    await user.click(screen.getByLabelText("Spoken language interpreter"));
    const language = screen.getByLabelText("Which language do you need an interpreter for?");
    await user.selectOptions(language, "Polish");
    expect(screen.getByRole("group", { name: "Communication" })).toBeTruthy();
    expect(screen.getByText("0 of 200 characters")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("10. review booking", async () => {
    start(
      "/book/check",
      held({ phase: "AccessNeedsEntered", contact: CONTACT, access: { needs: ["interpreter"], language: "Polish", note: "" } }),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Check your booking" })).toBeTruthy();
    expect(screen.getByText("Spoken language interpreter (Polish)")).toBeTruthy();
    expect(main().getAllByText("Monday, 11 January 2027 at 09:30").length).toBeGreaterThan(0);
    await expectNoAxeViolations();
  });

  it("11. pre-visit card", async () => {
    const { user, storage } = start("/book/check", held({ phase: "AccessNeedsEntered", contact: CONTACT, access: { needs: [], language: "", note: "" } }));
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));
    await screen.findByRole("heading", { level: 1, name: "Booking confirmed" });
    const card = screen.getByRole("region", { name: "Visit card" });
    const reference = within(card).getByText(/^DEMO-CLN-/).textContent ?? "";
    expect(isDemoId(reference)).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.clinicDraft)).toBeNull();
    expect(screen.getByRole("button", { name: "Print this card" })).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("12. visit card print styles keep only the card", async () => {
    const { user } = start("/book/check", held({ phase: "AccessNeedsEntered", contact: CONTACT, access: { needs: [], language: "", note: "" } }));
    await user.click(screen.getByRole("button", { name: "Confirm booking" }));
    await screen.findByRole("heading", { level: 1, name: "Booking confirmed" });
    // Tests run from the repository root.
    const clinicCss = readFileSync("apps/clinic-appointment-portal/src/clinic.css", "utf8");
    const themeCss = readFileSync("packages/a11y-core/src/themes/themes.css", "utf8");
    expect(clinicCss).toMatch(/@media print\s*\{[\s\S]*\.clinic-split__side[\s\S]*display: none !important;/);
    expect(themeCss).toMatch(/@media print\s*\{[\s\S]*\.aegis-footer,[\s\S]*\.aegis-notices,[\s\S]*\.aegis-no-print\s*\{\s*display: none !important;/);
    const printButton = screen.getByRole("button", { name: "Print this card" });
    expect(printButton.closest(".aegis-no-print")).not.toBeNull();
    expect(screen.getByRole("region", { name: "Visit card" }).closest(".aegis-no-print")).toBeNull();
    await expectNoAxeViolations();
  });

  it("13. find booking, no booking found", async () => {
    const { user } = start("/manage");
    await user.type(screen.getByLabelText("Booking reference"), "DEMO-CLN-ZZZZ");
    await user.click(screen.getByRole("button", { name: "Find booking" }));
    const summary = screen.getByRole("region", { name: "There is a problem" });
    expect(document.activeElement).toBe(summary);
    expect(within(summary).getByRole("link").textContent).toBe("No booking found with that reference. Check it and try again.");
    await expectNoAxeViolations();
  });

  it("14. reschedule grid", async () => {
    const { user } = start("/manage");
    await findSeeded(user);
    await user.click(screen.getByRole("button", { name: "Change the time" }));
    expect(screen.getByRole("grid", { name: "Times with Wei Zhang" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Thursday 14 January, 10:00 Your current time/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Monday 11 January, 09:00 Available/ }));
    expect(main().getByText(/New time held:/)).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("14b. confirming a new time releases the old one only then", async () => {
    const { user } = start("/manage");
    await findSeeded(user);
    await user.click(screen.getByRole("button", { name: "Change the time" }));
    await user.click(screen.getByRole("button", { name: /Monday 11 January, 09:00 Available/ }));
    await user.click(screen.getByRole("button", { name: "Confirm new time" }));
    const moved = await screen.findByRole("heading", { level: 2, name: "Booking moved" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(document.activeElement).toBe(moved);
    expect(main().getByText(/Monday, 11 January 2027 at 09:00\. The old time has been released\./)).toBeTruthy();
  });

  it("15. cancel dialog open", async () => {
    const { user } = start("/manage");
    await findSeeded(user);
    await user.click(screen.getByRole("button", { name: "Cancel this booking" }));
    const dialog = screen.getByRole("dialog", { name: "Cancel this booking?" });
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "No, keep it" }));
    await expectNoAxeViolations();
  });

  it("16. cancelled confirmation", async () => {
    const { user } = start("/manage");
    await findSeeded(user);
    await user.click(screen.getByRole("button", { name: "Cancel this booking" }));
    await user.click(screen.getByRole("button", { name: "Yes, cancel the booking" }));
    const heading = await screen.findByRole("heading", { level: 2, name: "Booking cancelled" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(document.activeElement).toBe(heading);
    await expectNoAxeViolations();
  });

  it("17. not found", async () => {
    start("/book/nowhere");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Page not found");
    expect(document.title).toBe("Page not found – Harbourside Clinics booking (demo)");
    await expectNoAxeViolations();
  });

  it("18. developer view on, drawer and quality gates card on the time page", async () => {
    const storage = draftWith({});
    createDraftStorage(storage).write(STORAGE_KEYS.clinicPrefs, { developerView: true, reducedMotion: false });
    start("/book/time", storage);
    const drawer = await screen.findByRole("complementary", { name: "Developer view: Choose who you see and when" });
    expect(within(drawer).getByRole("heading", { name: "Quality gates" })).toBeTruthy();
    expect(within(drawer).getByText(/Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed\./)).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("with the developer view off, no developer element is in the page", () => {
    start("/book/time", draftWith({}));
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.querySelector(".aegis-guide")).toBeNull();
  });
});
