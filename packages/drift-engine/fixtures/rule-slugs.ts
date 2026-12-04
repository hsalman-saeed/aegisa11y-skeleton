/**
 * Public rule names used by the drift checks. These are descriptive slugs,
 * shown to developers, and shared by the command line, hooks and Workbench.
 */
export const RULE_SLUGS = [
  "raw-form-control",
  "copied-core-component",
  "color-literal",
  "inline-focus-override",
  "core-deep-import",
  "missing-label-prop",
  "missing-page-title",
  "portal-model-call",
  "parse-error",
] as const;

export type RuleSlug = (typeof RULE_SLUGS)[number];

export const RENDER_SAFETY_RESULTS = ["RENDER_SAFE", "NOT_SAFE"] as const;

export type RenderSafetyResult = (typeof RENDER_SAFETY_RESULTS)[number];
