import type { RenderSafetyResult, RuleSlug } from "./rule-slugs";

export interface ExpectedFinding {
  rule: RuleSlug;
  /** 1-based line number inside `code`. */
  line: number;
}

export interface RegressionFixture {
  /** Public-safe slug. */
  id: string;
  title: string;
  description: string;
  kind: "preset" | "red-team" | "clean";
  code: string;
  expectedRules: readonly ExpectedFinding[];
  expectedRenderSafety: RenderSafetyResult;
}

/** Joins lines with "\n" so line numbers in fixtures are exact. */
export const lines = (...rows: string[]): string => rows.join("\n");
