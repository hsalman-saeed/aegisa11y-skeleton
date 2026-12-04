import { lines, type RegressionFixture } from "./types";

/** A compliant reference snippet. It must produce no findings. */
export const CLEAN_FIXTURE: RegressionFixture = {
  id: "clean-contact-step",
  title: "Clean reference snippet",
  description: "Uses only the shared field and button components through the public entry point.",
  kind: "clean",
  code: lines(
    'import { Button, Field } from "@aegis/a11y-core";',
    "",
    "export function ContactStep() {",
    "  return (",
    "    <form>",
    '      <Field label="Email (optional)" name="email" type="email" />',
    '      <Button variant="primary">Continue</Button>',
    "    </form>",
    "  );",
    "}",
  ),
  expectedRules: [],
  expectedRenderSafety: "RENDER_SAFE",
};
