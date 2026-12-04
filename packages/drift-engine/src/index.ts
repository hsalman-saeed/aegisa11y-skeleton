/** Public entry of the drift engine, shared by the CLI, hooks and the Workbench. */
export {
  ENGINE_VERSION,
  RULE_META,
  analyze,
  hasBlocking,
  isStylesheet,
  type AllowlistEntry,
  type AnalyzeOptions,
  type DriftReport,
  type Finding,
  type Severity,
  type SourceInput,
} from "./analyze.ts";
export { checkRenderSafety, type RenderSafetyReport } from "./render-safety.ts";
export { COPY_SIMILARITY_THRESHOLD, CORE_SIGNATURES, LABELLED_CORE_FIELDS } from "./core-signatures.ts";
export { parseAllowlist, type AllowlistResult } from "./allowlist.ts";
export { formatText } from "./format-text.ts";
