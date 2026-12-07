/**
 * Property checks on a rendered preview, run with fast-check inside the
 * sandbox. Each property draws focusable elements at random, with a fixed
 * seed so the same preview always gives the same result.
 */
import fc from "fast-check";
import { PROPERTY_RUNS, type PropertySummary } from "./protocol";

const FOCUSABLE = [
  "a[href]",
  "button",
  'input:not([type="hidden"])',
  "select",
  "textarea",
  "summary",
  "[tabindex]",
  '[contenteditable="true"]',
].join(", ");

const SEED = 7741;

const text = (value: string | null | undefined): string => (value ?? "").replace(/\s+/g, " ").trim();

/** A simplified accessible name: labelledby, aria-label, label, content, alt, title. */
export const accessibleName = (element: Element): string => {
  const doc = element.ownerDocument;
  const labelledBy = element.getAttribute("aria-labelledby");
  if (labelledBy) {
    const joined = labelledBy
      .split(/\s+/)
      .map((id) => text(doc.getElementById(id)?.textContent))
      .join(" ");
    if (text(joined)) return text(joined);
  }
  const ariaLabel = text(element.getAttribute("aria-label"));
  if (ariaLabel) return ariaLabel;
  if (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) {
    const fromLabels = text([...(element.labels ?? [])].map((l) => l.textContent).join(" "));
    if (fromLabels) return fromLabels;
    if (element instanceof HTMLInputElement && ["button", "submit", "reset"].includes(element.type)) return text(element.value);
  }
  const content = text(element.textContent) || text([...element.querySelectorAll("img[alt]")].map((i) => i.getAttribute("alt")).join(" "));
  if (content) return content;
  return text(element.getAttribute("title"));
};

const describe = (element: Element, index: number): string => `<${element.tagName.toLowerCase()}> number ${index + 1}`;

const PROPERTIES: readonly { name: string; holds: (element: Element) => boolean }[] = [
  {
    name: "every focusable element has an accessible name",
    holds: (element) => accessibleName(element).length > 0,
  },
  {
    name: "no focusable element uses a positive tabindex or sits inside hidden content",
    holds: (element) => {
      const tabindex = Number(element.getAttribute("tabindex") ?? "0");
      return !(tabindex > 0) && element.closest('[aria-hidden="true"]') === null;
    },
  },
];

export const runPreviewProperties = (root: Element, runs: number = PROPERTY_RUNS): PropertySummary => {
  const elements = [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.getAttribute("tabindex") !== "-1");
  const failures: string[] = [];
  if (elements.length === 0) return { runs, checked: 0, failures };
  for (const property of PROPERTIES) {
    const result = fc.check(
      fc.property(fc.nat({ max: elements.length - 1 }), (index) => {
        const element = elements[index];
        return element !== undefined && property.holds(element);
      }),
      { numRuns: runs, seed: SEED },
    );
    if (result.failed) {
      const index = result.counterexample?.[0] ?? 0;
      const element = elements[index];
      failures.push(`Property failed: ${property.name} (counterexample: ${element ? describe(element, index) : "unknown"})`);
    }
  }
  return { runs, checked: elements.length, failures };
};
