/**
 * The narrow page API that the Workbench page registers on window while it is
 * mounted. The agent's website actions (site-actions.ts) only call this API,
 * and every method calls the same functions the page's own buttons use, so
 * the assistant and the manual UI share one set of rules.
 */
import type { PatchFile } from "@aegis/advisor-proxy/contract";

/** Every result an action returns. coverageNote is always the approved automation ceiling sentence. */
export interface AgentResult {
  ok: boolean;
  reason?: string;
  coverageNote: string;
  [key: string]: unknown;
}

export interface PreviewEdit {
  file: PatchFile;
  find: string;
  replace: string;
}

export interface PreviewArgs {
  rule: string;
  explanation?: string;
  edits: PreviewEdit[];
}

export interface AcceptArgs {
  previewId: string;
}

/** Read-only check run before the confirmation dialog opens. */
export type AcceptCheck = { ok: true; details: Record<string, string> } | { ok: false; reason: string };

export interface WorkbenchPageApi {
  getState(): AgentResult;
  runDriftScan(): AgentResult;
  checkRenderSafety(): AgentResult;
  listFindings(): AgentResult;
  applyPatchPreview(args: PreviewArgs): Promise<AgentResult>;
  checkAccept(args: AcceptArgs): AcceptCheck;
  acceptPatch(args: AcceptArgs): Promise<AgentResult>;
}

declare global {
  interface Window {
    AegisWorkbenchPage?: WorkbenchPageApi;
  }
}

/** Length of the short preview ID the agent passes back to accept a draft. */
export const PREVIEW_ID_LENGTH = 16;
