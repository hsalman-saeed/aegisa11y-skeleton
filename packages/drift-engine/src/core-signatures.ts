/**
 * Structural fingerprints of the interactive elements inside the shared
 * foundation's components. A unit test re-derives them from the real core
 * sources, so this table cannot fall out of step with the components.
 */
import type { Signature } from "./normalize.ts";

export const CORE_SIGNATURES: readonly Signature[] = [
  { component: "Button", tokens: ["button", "content", "/"] },
  { component: "CheckboxGroupField", tokens: ["checkbox", "/"] },
  { component: "DateTimeField", tokens: ["textbox", "/"] },
  { component: "SelectField", tokens: ["combobox", "content", "/"] },
  { component: "SelectField", tokens: ["option", "content", "/"] },
  { component: "TextAreaField", tokens: ["textbox", "/"] },
  { component: "TextField", tokens: ["textbox", "/"] },
];

/** Core field components that must always receive a non-empty label. */
export const LABELLED_CORE_FIELDS: ReadonlySet<string> = new Set([
  "Field",
  "TextField",
  "TextAreaField",
  "SelectField",
  "CheckboxGroupField",
  "DateTimeField",
]);

/** Near-copy threshold for shingle similarity. */
export const COPY_SIMILARITY_THRESHOLD = 0.85;
