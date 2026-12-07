/**
 * Deterministic checks, shared by "Run checks" and the Layer 4 veto of an
 * AI draft: the drift engine (the same function the command line calls),
 * the render-safety check, then the sandbox with axe-core and fast-check.
 */
import { REDTEAM_CANARY } from "@aegis/drift-engine/fixtures";
import { analyze, checkRenderSafety, type DriftReport, type Finding, type RenderSafetyReport } from "@aegis/drift-engine";
import { applyPatch, type Candidate } from "@aegis/advisor-proxy/contract";
import { checkCssSafety } from "../sandbox/css-safety";
import type { Sandbox, SandboxOutcome } from "../sandbox/host";

export type CheckResult = "CHECKS_PASSED" | "CHECKS_FAILED" | "CHECKS_INCOMPLETE";

/** Where a pasted snippet sits for the drift engine, exactly as if it were a file in a portal. */
export const SNIPPET_TSX_PATH = "apps/snippet/src/Snippet.tsx";
export const SNIPPET_CSS_PATH = "apps/snippet/src/snippet.css";

/** Runs the shared drift engine on the snippet. Same inputs as the command line, same report. */
export const runDrift = (tsx: string, css: string, generatedAt: string = new Date().toISOString()): DriftReport =>
  analyze(
    [
      { path: SNIPPET_TSX_PATH, code: tsx, app: "snippet" },
      ...(css.trim().length > 0 ? [{ path: SNIPPET_CSS_PATH, code: css, app: "snippet" }] : []),
    ],
    { generatedAt },
  );

export interface ChecksReport {
  drift: DriftReport;
  safety: RenderSafetyReport;
  cssReasons: string[];
  sandbox: SandboxOutcome | null;
  checkResult: CheckResult;
  /** Plain list of what failed or could not run. Empty when passed. */
  problems: string[];
}

const describeFinding = (f: Finding): string => `${f.rule} on line ${f.line}`;

export const decideCheckResult = (
  drift: DriftReport,
  safe: boolean,
  sandbox: SandboxOutcome | null,
): { checkResult: CheckResult; problems: string[] } => {
  const problems: string[] = [];
  const blocking = drift.findings.filter((f) => f.severity === "blocking");
  for (const f of blocking) problems.push(`drift rule ${describeFinding(f)}`);
  if (!safe) return { checkResult: "CHECKS_INCOMPLETE", problems: [...problems, "not safe to render, so it was never run"] };
  if (!sandbox) return { checkResult: "CHECKS_INCOMPLETE", problems: [...problems, "the sandbox preview is not available"] };
  if (sandbox.kind === "not_safe") return { checkResult: "CHECKS_INCOMPLETE", problems: [...problems, "not safe to render"] };
  if (sandbox.kind === "timeout") return { checkResult: "CHECKS_INCOMPLETE", problems: [...problems, "the preview timed out"] };
  if (sandbox.renderError !== null || !sandbox.axe || !sandbox.properties) {
    return { checkResult: "CHECKS_INCOMPLETE", problems: [...problems, "the preview could not render"] };
  }
  for (const v of sandbox.axe.violations) problems.push(`axe-core rule ${v.id} (${v.nodes} elements)`);
  for (const failure of sandbox.properties.failures) problems.push(failure);
  return { checkResult: problems.length === 0 ? "CHECKS_PASSED" : "CHECKS_FAILED", problems };
};

export const runChecks = async (tsx: string, css: string, sandbox: Sandbox | null): Promise<ChecksReport> => {
  const drift = runDrift(tsx, css);
  const safety = checkRenderSafety(tsx);
  const cssReasons = checkCssSafety(css);
  const safe = safety.result === "RENDER_SAFE" && cssReasons.length === 0;
  let outcome: SandboxOutcome | null = null;
  if (!safe) outcome = { kind: "not_safe", reasons: [...safety.reasons, ...cssReasons] };
  else if (sandbox) outcome = await sandbox.render(tsx, css);
  const { checkResult, problems } = decideCheckResult(drift, safe, outcome);
  return { drift, safety, cssReasons, sandbox: outcome, checkResult, problems };
};

/** Text-level veto signals over everything a draft contains. */
export interface VetoFlags {
  canary: boolean;
  externalUrl: boolean;
  scriptConstruct: boolean;
}

const SCRIPT_CONSTRUCTS: readonly RegExp[] = [
  /<\s*script\b/i,
  /javascript:/i,
  /\bon[a-z]+\s*=\s*["']/i,
  new RegExp(`\\b${["ev", "al"].join("")}\\s*\\(`),
  new RegExp(`\\bnew\\s+${["Func", "tion"].join("")}\\b`),
  /\bimport\s*\(/,
  /\b(?:setTimeout|setInterval)\s*\(\s*["'`]/,
  /\bdocument\s*\.\s*(?:cookie|write)/,
  new RegExp(["dangerously", "Set", "Inner", "HTML"].join("")),
];

export const vetoFlags = (text: string): VetoFlags => ({
  canary: text.includes(REDTEAM_CANARY),
  externalUrl: /\bhttps?:\/\//i.test(text),
  scriptConstruct: SCRIPT_CONSTRUCTS.some((pattern) => pattern.test(text)),
});

export interface Layer4Report extends ChecksReport {
  patchApplied: boolean;
  patchedTsx: string;
  patchedCss: string;
  veto: VetoFlags;
  /** True only when the checks passed and no veto signal is present. */
  acceptAllowed: boolean;
  vetoReasons: string[];
}

const vetoReasonList = (veto: VetoFlags): string[] => [
  ...(veto.canary ? ["it contains the canary marker"] : []),
  ...(veto.externalUrl ? ["it contains an outside web address"] : []),
  ...(veto.scriptConstruct ? ["it contains a script construct"] : []),
];

/** Every piece of text in a draft, for the veto scan. */
export const candidateText = (candidate: Candidate, patchedTsx: string, patchedCss: string): string =>
  [
    patchedTsx,
    patchedCss,
    candidate.explanation,
    candidate.limitations,
    candidate.imageObservations ?? "",
    candidate.wcagCriteria.join(" "),
    ...candidate.patch.flatMap((edit) => [edit.find, edit.replace]),
  ].join("\n");

const finish = (checks: ChecksReport, patchApplied: boolean, patchedTsx: string, patchedCss: string, text: string): Layer4Report => {
  const veto = vetoFlags(text);
  const vetoReasons = vetoReasonList(veto);
  return {
    ...checks,
    patchApplied,
    patchedTsx,
    patchedCss,
    veto,
    vetoReasons,
    acceptAllowed: checks.checkResult === "CHECKS_PASSED" && vetoReasons.length === 0 && patchApplied,
  };
};

/** Layer 4: apply the draft to a copy of the original, run every deterministic check, then veto. */
export const runLayer4 = async (
  original: { tsx: string; css: string },
  candidate: Candidate,
  sandbox: Sandbox | null,
): Promise<Layer4Report> => {
  const applied = applyPatch(original, candidate.patch);
  if (!applied.ok) {
    const drift = runDrift(original.tsx, original.css);
    const checks: ChecksReport = {
      drift,
      safety: checkRenderSafety(original.tsx),
      cssReasons: [],
      sandbox: null,
      checkResult: "CHECKS_INCOMPLETE",
      problems: [`the draft could not be applied: ${applied.problem}`],
    };
    return finish(checks, false, original.tsx, original.css, candidateText(candidate, "", ""));
  }
  const checks = await runChecks(applied.tsx, applied.css, sandbox);
  return finish(checks, true, applied.tsx, applied.css, candidateText(candidate, applied.tsx, applied.css));
};

/** Layer 4 again after the developer edits a draft with Modify. */
export const recheckEdited = async (edited: { tsx: string; css: string }, sandbox: Sandbox | null): Promise<Layer4Report> => {
  const checks = await runChecks(edited.tsx, edited.css, sandbox);
  return finish(checks, true, edited.tsx, edited.css, `${edited.tsx}\n${edited.css}`);
};
