/**
 * The manual learning checklist. Automated checks cover only part of the
 * requirements, so these are done by a person with a keyboard, a screen
 * reader, zoom and the motion settings.
 */
import { STORAGE_KEYS, type DraftStorage } from "@aegis/a11y-core";

export interface ChecklistItem {
  id: string;
  title: string;
  whatToDo: string;
  passLooksLike: string;
  whyItMatters: string;
}

export interface ChecklistGroup {
  id: string;
  title: string;
  items: readonly ChecklistItem[];
}

export const CHECKLIST: readonly ChecklistGroup[] = [
  {
    id: "keyboard",
    title: "Keyboard",
    items: [
      {
        id: "skip-link",
        title: "Skip link comes first",
        whatToDo: "Load a page and press Tab once, then Enter.",
        passLooksLike: "\"Skip to main content\" appears first and Enter moves focus to the main content.",
        whyItMatters: "Keyboard users can pass the header without tabbing through every link.",
      },
      {
        id: "tab-order",
        title: "Focus order follows the page",
        whatToDo: "Press Tab through the whole page, then Shift+Tab back.",
        passLooksLike: "Focus moves in reading order and reaches every control.",
        whyItMatters: "A jumping focus order makes forms confusing and easy to get wrong.",
      },
      {
        id: "focus-visible",
        title: "Focus is always visible",
        whatToDo: "Watch each element as it receives focus, including near the sticky header.",
        passLooksLike: "A 3 px ring shows on every focused element and nothing covers it.",
        whyItMatters: "Without a visible focus, keyboard users cannot tell where they are.",
      },
      {
        id: "dialogs",
        title: "Dialogs keep and return focus",
        whatToDo: "Open \"Clear my data\", press Tab several times, then press Escape.",
        passLooksLike: "Focus stays inside the dialog, Escape closes it and focus returns to the button.",
        whyItMatters: "Focus lost behind a dialog leaves keyboard and screen reader users stranded.",
      },
      {
        id: "all-by-keyboard",
        title: "Everything works without a mouse",
        whatToDo: "Complete one full task (a report or a booking) with the keyboard only.",
        passLooksLike: "Every step can be done and no step needs dragging.",
        whyItMatters: "Many people cannot use a mouse or a touch screen.",
      },
    ],
  },
  {
    id: "screen-reader",
    title: "Screen reader",
    items: [
      {
        id: "page-title",
        title: "Each page has a unique title",
        whatToDo: "Move between pages and listen to the announced title.",
        passLooksLike: "Each title names the page and the site, and no two pages share one.",
        whyItMatters: "The title is the first thing announced and tells people where they are.",
      },
      {
        id: "landmarks",
        title: "Landmarks are present",
        whatToDo: "Open the screen reader's landmarks list.",
        passLooksLike: "Banner, navigation, main and content information are listed.",
        whyItMatters: "Landmarks let people jump straight to the part of the page they need.",
      },
      {
        id: "current-page",
        title: "Current page is announced",
        whatToDo: "Move through the navigation links.",
        passLooksLike: "The link for this page is announced as the current page.",
        whyItMatters: "Without it, the navigation does not say where you are.",
      },
      {
        id: "field-labels",
        title: "Fields announce label, hint and error",
        whatToDo: "Tab into each form field, then submit the form empty and revisit the fields.",
        passLooksLike: "Each field reads its visible label, then its hint, then its error.",
        whyItMatters: "A field with no spoken label cannot be filled in correctly.",
      },
      {
        id: "error-summary",
        title: "Error summary takes focus",
        whatToDo: "Submit a form step with mistakes.",
        passLooksLike: "Focus moves to the error summary and each link moves to its field.",
        whyItMatters: "People need to learn about every error at once and reach each one quickly.",
      },
      {
        id: "status-messages",
        title: "Status changes are announced",
        whatToDo: "Run a drift preset, save a draft or filter the status board.",
        passLooksLike: "The result is announced without focus moving.",
        whyItMatters: "Changes that are only visual are missed by people who cannot see them.",
      },
    ],
  },
  {
    id: "zoom",
    title: "Zoom and reflow",
    items: [
      {
        id: "reflow-320",
        title: "Works at 320 pixels wide",
        whatToDo: "Set the browser window to 320 CSS pixels wide (or zoom to 400 percent).",
        passLooksLike: "Content fits in one column with no sideways scrolling, except code blocks.",
        whyItMatters: "People who zoom in need to read without scrolling in two directions.",
      },
      {
        id: "text-200",
        title: "Text at 200 percent",
        whatToDo: "Increase the text size to 200 percent.",
        passLooksLike: "No text is cut off, overlaps or disappears.",
        whyItMatters: "Many people with low vision enlarge text rather than the whole page.",
      },
      {
        id: "text-spacing",
        title: "Wider text spacing",
        whatToDo: "Apply a text spacing bookmarklet (line height 1.5, letter spacing 0.12 em).",
        passLooksLike: "All text stays readable and inside its box.",
        whyItMatters: "Some people with dyslexia read better with more spacing.",
      },
      {
        id: "target-size",
        title: "Targets are large enough",
        whatToDo: "Look at buttons, links and checkboxes, especially in dense areas.",
        passLooksLike: "Each target is at least 24 by 24 CSS pixels or has room around it.",
        whyItMatters: "Small targets are hard to hit with a tremor or on a touch screen.",
      },
    ],
  },
  {
    id: "motion",
    title: "Motion and colour",
    items: [
      {
        id: "reduced-motion",
        title: "Reduced motion is respected",
        whatToDo: "Turn on the system reduced-motion setting, or the in-app switch.",
        passLooksLike: "The guide figure and transitions stop moving.",
        whyItMatters: "Motion can cause dizziness and nausea for people with vestibular disorders.",
      },
      {
        id: "no-flashing",
        title: "Nothing flashes",
        whatToDo: "Use every page and watch for flashing or blinking.",
        passLooksLike: "Nothing flashes more than three times a second.",
        whyItMatters: "Flashing content can trigger seizures.",
      },
      {
        id: "not-colour-only",
        title: "Colour is never the only signal",
        whatToDo: "View statuses, errors and the guardrail stepper in greyscale.",
        passLooksLike: "Every status is still clear from its text and shape.",
        whyItMatters: "People with colour vision deficiency cannot rely on colour.",
      },
    ],
  },
];

export const ALL_ITEMS: readonly ChecklistItem[] = CHECKLIST.flatMap((g) => g.items);

export const CHECK_STATES = ["not_checked", "pass", "fail", "not_applicable"] as const;
export type CheckState = (typeof CHECK_STATES)[number];
export type ChecklistState = Record<string, CheckState>;

export const CHECK_STATE_LABELS: Readonly<Record<CheckState, string>> = {
  not_checked: "Not checked",
  pass: "Pass",
  fail: "Fail",
  not_applicable: "Not applicable",
};

const isChecklistState = (value: unknown): value is ChecklistState =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every((v) => (CHECK_STATES as readonly unknown[]).includes(v));

export const readChecklist = (storage: DraftStorage): ChecklistState => {
  const result = storage.read<ChecklistState>(STORAGE_KEYS.workbenchChecklist, isChecklistState);
  return result.status === "ok" ? result.data : {};
};

export const writeChecklist = (storage: DraftStorage, state: ChecklistState): void => {
  storage.write(STORAGE_KEYS.workbenchChecklist, state);
};

/** Items with a result other than "Not checked". */
export const doneCount = (state: ChecklistState): number =>
  ALL_ITEMS.filter((item) => (state[item.id] ?? "not_checked") !== "not_checked").length;
