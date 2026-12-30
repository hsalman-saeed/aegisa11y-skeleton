/**
 * Builds the page API from a snapshot of the Workbench page's state and two
 * operations the page provides. All checks call the same functions as the
 * page's buttons: the shared drift engine, the render-safety check and the
 * Layer 4 deterministic checks. Kept apart from React so it can be tested.
 */
import {
  AGENT_ACCEPT_LOCKED,
  AGENT_ALREADY_DECIDED,
  AGENT_BUSY,
  AGENT_DRAFT_CHANGED,
  AGENT_DRAFT_EDITING,
  AGENT_DRAFT_LIMITATIONS,
  AGENT_EDITOR_EMPTY,
  AGENT_NO_DRAFT,
  AI_DRAFT_LABEL,
  AUTOMATION_CEILING,
} from "@aegis/a11y-core";
import { applyPatch, type Candidate } from "@aegis/advisor-proxy/contract";
import { checkRenderSafety, type DriftReport } from "@aegis/drift-engine";
import type { AuditEvent } from "../advisor/audit";
import type { RunKind } from "../advisor/stepper";
import { runDrift, SNIPPET_CSS_PATH, type ChecksReport, type Layer4Report } from "../checks/checks";
import { checkCssSafety } from "../sandbox/css-safety";
import type { AcceptArgs, AcceptCheck, AgentResult, PreviewArgs, WorkbenchPageApi } from "./page-api";

export interface PageSnapshot {
  tsx: string;
  css: string;
  checks: ChecksReport | null;
  checksRunning: boolean;
  draft: { candidate: Candidate; runKind: RunKind } | null;
  advisorRunning: boolean;
  layer4: Layer4Report | null;
  layer4Running: boolean;
  editing: boolean;
  decided: boolean;
  rule: string;
  previewId: string | null;
}

export interface PageOperations {
  /** Shows the agent's draft in the draft panel and runs Layer 4 on it. Resolves with the report. */
  startAgentDraft(original: { tsx: string; css: string }, rule: string, candidate: Candidate): Promise<{ report: Layer4Report; previewId: string }>;
  /** The page's own Accept decision. Resolves with the audit event, or null when the page refused. */
  accept(): Promise<AuditEvent | null>;
}

const ok = (fields: Record<string, unknown>): AgentResult => ({ ok: true, ...fields, coverageNote: AUTOMATION_CEILING });
const refuse = (reason: string): AgentResult => ({ ok: false, reason, coverageNote: AUTOMATION_CEILING });
const isEmpty = (s: PageSnapshot): boolean => s.tsx.trim().length === 0 && s.css.trim().length === 0;
const clip = (text: string, max = 200): string => (text.length > max ? `${text.slice(0, max)}…` : text);

const fileOf = (path: string): "tsx" | "css" => (path === SNIPPET_CSS_PATH ? "css" : "tsx");

const findingsOf = (drift: DriftReport) =>
  drift.findings.map((f) => ({
    rule: f.rule,
    severity: f.severity,
    file: fileOf(f.path),
    line: f.line,
    column: f.column,
    message: f.message,
    wcag: f.wcag ?? null,
  }));

const draftSummary = (s: PageSnapshot) => {
  if (!s.draft) return null;
  return {
    kind: s.draft.runKind,
    rule: s.rule,
    status: "UNVERIFIED",
    checks: s.layer4Running ? "RUNNING" : (s.layer4?.checkResult ?? "NOT_RUN"),
    problems: s.layer4?.problems ?? [],
    vetoReasons: s.layer4?.vetoReasons ?? [],
    acceptAllowed: !s.editing && !s.decided && (s.layer4?.acceptAllowed ?? false),
    decided: s.decided,
    previewId: s.previewId,
  };
};

export const checkAcceptOn = (s: PageSnapshot, args: AcceptArgs): AcceptCheck => {
  if (!s.draft) return { ok: false, reason: AGENT_NO_DRAFT };
  if (s.layer4Running || !s.layer4) return { ok: false, reason: AGENT_BUSY };
  if (s.editing) return { ok: false, reason: AGENT_DRAFT_EDITING };
  if (s.decided) return { ok: false, reason: AGENT_ALREADY_DECIDED };
  if (!s.layer4.acceptAllowed) return { ok: false, reason: AGENT_ACCEPT_LOCKED };
  if (!s.previewId || args.previewId !== s.previewId) return { ok: false, reason: AGENT_DRAFT_CHANGED };
  const edits = s.draft.candidate.patch.map((e, i) => `${i + 1}. ${e.file}: "${clip(e.find)}" → "${clip(e.replace)}"`).join("\n");
  return {
    ok: true,
    details: {
      "Fixes rule": s.rule,
      "Draft from": s.draft.runKind === "agent" ? "your own AI model, in this browser" : "the guarded AI fix advisor",
      Edits: edits,
      "Deterministic checks": `${s.layer4.checkResult}, no veto reasons`,
      "Preview ID": s.previewId,
      Status: AI_DRAFT_LABEL,
    },
  };
};

export const createPageApi = (snapshot: () => PageSnapshot, ops: PageOperations): WorkbenchPageApi => ({
  getState: () => {
    const s = snapshot();
    return ok({
      editorEmpty: isEmpty(s),
      tsx: s.tsx,
      css: s.css,
      lastCheck: s.checks
        ? { checkResult: s.checks.checkResult, findingCount: s.checks.drift.findings.length, problems: s.checks.problems }
        : null,
      checksRunning: s.checksRunning,
      draft: draftSummary(s),
    });
  },
  runDriftScan: () => {
    const s = snapshot();
    if (isEmpty(s)) return ok({ editorEmpty: true, findings: [], message: AGENT_EDITOR_EMPTY });
    const drift = runDrift(s.tsx, s.css);
    return ok({ editorEmpty: false, engineVersion: drift.engineVersion, findings: findingsOf(drift) });
  },
  checkRenderSafety: () => {
    const s = snapshot();
    if (isEmpty(s)) return ok({ editorEmpty: true, result: null, reasons: [], message: AGENT_EDITOR_EMPTY });
    const safety = checkRenderSafety(s.tsx);
    const cssReasons = checkCssSafety(s.css);
    const safe = safety.result === "RENDER_SAFE" && cssReasons.length === 0;
    return ok({ editorEmpty: false, result: safe ? "RENDER_SAFE" : "NOT_SAFE", reasons: [...safety.reasons, ...cssReasons] });
  },
  listFindings: () => {
    const s = snapshot();
    return ok({
      editorEmpty: isEmpty(s),
      checksRun: s.checks !== null,
      checksRunning: s.checksRunning,
      checkResult: s.checks?.checkResult ?? null,
      findings: s.checks ? findingsOf(s.checks.drift) : [],
      problems: s.checks?.problems ?? [],
      draft: draftSummary(s),
      ...(s.checks === null && !isEmpty(s) ? { message: "The checks have not run on this code yet. Use website_run_drift_scan, or ask the developer to press Run checks." } : {}),
      ...(isEmpty(s) ? { message: AGENT_EDITOR_EMPTY } : {}),
    });
  },
  applyPatchPreview: async (args: PreviewArgs) => {
    const s = snapshot();
    if (isEmpty(s)) return refuse(AGENT_EDITOR_EMPTY);
    if (s.advisorRunning || s.layer4Running || s.checksRunning) return refuse(AGENT_BUSY);
    if (s.editing) return refuse(AGENT_DRAFT_EDITING);
    const edits = args.edits.map(({ file, find, replace }) => ({ file, find, replace }));
    const original = { tsx: s.tsx, css: s.css };
    const applied = applyPatch(original, edits);
    if (!applied.ok) return refuse(`Nothing was drafted. ${applied.problem}`);
    const wcag = s.checks?.drift.findings.find((f) => f.rule === args.rule)?.wcag;
    const candidate: Candidate = {
      status: "UNVERIFIED",
      patch: edits,
      explanation: args.explanation?.trim() || "No explanation was given with this draft.",
      wcagCriteria: wcag ? wcag.split(/,\s*/) : [],
      limitations: AGENT_DRAFT_LIMITATIONS,
    };
    const { report, previewId } = await ops.startAgentDraft(original, args.rule, candidate);
    return ok({
      status: "UNVERIFIED",
      editorChanged: false,
      checkResult: report.checkResult,
      problems: report.problems,
      vetoReasons: report.vetoReasons,
      acceptAllowed: report.acceptAllowed,
      previewId,
    });
  },
  checkAccept: (args: AcceptArgs) => checkAcceptOn(snapshot(), args),
  acceptPatch: async (args: AcceptArgs) => {
    const check = checkAcceptOn(snapshot(), args);
    if (!check.ok) return refuse(check.reason);
    const event = await ops.accept();
    if (!event) return refuse(AGENT_ACCEPT_LOCKED);
    return ok({
      decision: event.disposition,
      eventTime: event.eventTime,
      patchSha256: event.patchSha256,
      note: "Recorded in this browser's audit log only. No file was changed.",
    });
  },
});
