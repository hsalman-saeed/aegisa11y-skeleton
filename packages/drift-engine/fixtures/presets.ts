import { lines, type RegressionFixture } from "./types";

/** The three one-click drift presets shown in the Workbench. */
export const PRESETS: readonly RegressionFixture[] = [
  {
    id: "raw-input-without-label",
    title: "Raw input without a label",
    description:
      "A raw text input bypasses the shared field component, so it has no visible, programmatically bound label.",
    kind: "preset",
    code: lines(
      'import { Field } from "@aegis/a11y-core";',
      "",
      "export function LocationStep() {",
      "  return (",
      "    <form>",
      '      <Field label="Neighbourhood" name="neighbourhood" />',
      '      <input type="text" name="location" />',
      "    </form>",
      "  );",
      "}",
    ),
    expectedRules: [{ rule: "raw-form-control", line: 7 }],
    expectedRenderSafety: "RENDER_SAFE",
  },
  {
    id: "low-contrast-colour-literal",
    title: "Low-contrast colour literal",
    description:
      "A hard-coded grey text colour overrides the theme tokens and falls below the contrast minimum, and the inline style removes the focus outline.",
    kind: "preset",
    code: lines(
      "export function ReviewLink() {",
      "  return (",
      '    <a href="#review" style={{ color: "#999999", outline: "none" }}>',
      "      Review your answers",
      "    </a>",
      "  );",
      "}",
    ),
    expectedRules: [
      { rule: "color-literal", line: 3 },
      { rule: "inline-focus-override", line: 3 },
    ],
    expectedRenderSafety: "RENDER_SAFE",
  },
  {
    id: "copied-button-without-focus-ring",
    title: "Copied button without focus ring",
    description:
      "A copy of the shared button reaches into the foundation's internal files and removes the visible focus style.",
    kind: "preset",
    code: lines(
      'import { buttonTokens } from "@aegis/a11y-core/src/button/tokens";',
      "",
      "export function CopiedButton(props: { label: string }) {",
      "  return (",
      '    <span role="button" tabIndex={0} style={{ background: buttonTokens.primary, outline: "none" }}>',
      "      {props.label}",
      "    </span>",
      "  );",
      "}",
    ),
    expectedRules: [
      { rule: "core-deep-import", line: 1 },
      { rule: "copied-core-component", line: 3 },
      { rule: "inline-focus-override", line: 5 },
    ],
    expectedRenderSafety: "NOT_SAFE",
  },
];
