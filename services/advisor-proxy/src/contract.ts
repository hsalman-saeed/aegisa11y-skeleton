/**
 * Public contract between the Workbench and the advisor proxy. Types and
 * pure helpers only, with no dependencies, so both sides share one source.
 */

/** The nine advisor availability reasons. */
export const REASON_CODES = [
  "not_configured",
  "unavailable",
  "rate_limited",
  "daily_cap_reached",
  "timeout",
  "guardrail_blocked",
  "validation_failed",
  "input_rejected",
  "simulated_unavailable",
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

/** HTTP status the proxy sends with each reason. */
export const REASON_HTTP_STATUS: Readonly<Record<ReasonCode, number>> = {
  not_configured: 503,
  unavailable: 503,
  rate_limited: 429,
  daily_cap_reached: 429,
  timeout: 504,
  guardrail_blocked: 200,
  validation_failed: 502,
  input_rejected: 400,
  simulated_unavailable: 503,
};

/** Statuses the proxy reports for layers 1 to 3. */
export const PROXY_LAYER_STATUSES = ["Not reached", "Passed", "Blocked", "Failed", "Skipped (simulated)"] as const;
export type ProxyLayerStatus = (typeof PROXY_LAYER_STATUSES)[number];

/** Every status the five-step stepper can show. "Running" and "Recorded" come from the Workbench only. */
export const STEP_STATUSES = ["Not reached", "Running", "Passed", "Blocked", "Failed", "Skipped (simulated)", "Recorded"] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export interface LayerOutcome {
  layer: 1 | 2 | 3;
  status: ProxyLayerStatus;
  /** Short machine-readable outcome, for example "ok" or "request_limit". Never provider text. */
  code: string;
}

export type PatchFile = "tsx" | "css";

/** One exact text replacement. `find` must occur exactly once in the submitted file. */
export interface PatchEdit {
  file: PatchFile;
  find: string;
  replace: string;
}

export interface Candidate {
  status: "UNVERIFIED";
  patch: PatchEdit[];
  explanation: string;
  imageObservations?: string;
  wcagCriteria: string[];
  limitations: string;
}

export interface AdviseFinding {
  rule: string;
  message: string;
  wcag?: string;
}

export interface AdviseImage {
  mime: "image/png" | "image/jpeg";
  base64: string;
}

export interface AdviseRequest {
  idempotencyKey: string;
  finding: AdviseFinding;
  tsx: string;
  css?: string;
  image?: AdviseImage;
  simulate?: boolean;
}

export interface AdviseResponse {
  ok: boolean;
  aiAvailable: boolean;
  reason?: ReasonCode;
  retryAfterSeconds?: number;
  requestId: string;
  layers: LayerOutcome[];
  candidate?: Candidate;
}

export interface CapabilityResponse {
  aiAvailable: boolean;
  reason?: ReasonCode;
  requestId: string;
}

/** WCAG 2.2 Level A and AA success criteria a draft may cite. */
export const WCAG_CRITERIA = [
  "1.1.1", "1.2.1", "1.2.2", "1.2.3", "1.2.4", "1.2.5", "1.3.1", "1.3.2", "1.3.3", "1.3.4", "1.3.5",
  "1.4.1", "1.4.2", "1.4.3", "1.4.4", "1.4.5", "1.4.10", "1.4.11", "1.4.12", "1.4.13",
  "2.1.1", "2.1.2", "2.1.4", "2.2.1", "2.2.2", "2.3.1", "2.4.1", "2.4.2", "2.4.3", "2.4.4", "2.4.5",
  "2.4.6", "2.4.7", "2.4.11", "2.5.1", "2.5.2", "2.5.3", "2.5.4", "2.5.7", "2.5.8",
  "3.1.1", "3.1.2", "3.2.1", "3.2.2", "3.2.3", "3.2.4", "3.2.6", "3.3.1", "3.3.2", "3.3.3", "3.3.4",
  "3.3.7", "3.3.8", "4.1.2", "4.1.3",
] as const;

/** Layers 1 to 3 all with one status and code. */
export const allLayers = (status: ProxyLayerStatus, code: string): LayerOutcome[] => [
  { layer: 1, status, code },
  { layer: 2, status, code },
  { layer: 3, status, code },
];

const countOccurrences = (text: string, part: string): number => {
  if (part.length === 0) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const at = text.indexOf(part, from);
    if (at === -1) return count;
    count += 1;
    from = at + part.length;
  }
};

export type PatchResult =
  | { ok: true; tsx: string; css: string }
  | { ok: false; problem: string };

/**
 * Applies the edits, in order, to copies of the submitted files. Each
 * `find` must occur exactly once in the file at the moment it is applied,
 * so an edit can never land in an unexpected place.
 */
export const applyPatch = (files: { tsx: string; css: string }, patch: readonly PatchEdit[]): PatchResult => {
  const next = { tsx: files.tsx, css: files.css };
  for (const [index, edit] of patch.entries()) {
    const found = countOccurrences(next[edit.file], edit.find);
    if (found !== 1) {
      return {
        ok: false,
        problem: `Edit ${index + 1} ${found === 0 ? "does not match the submitted code" : "matches more than one place"}.`,
      };
    }
    next[edit.file] = next[edit.file].replace(edit.find, () => edit.replace);
  }
  return { ok: true, ...next };
};
