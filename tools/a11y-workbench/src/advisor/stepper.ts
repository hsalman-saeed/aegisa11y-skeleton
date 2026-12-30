/**
 * Builds the five guardrail steps from what really happened. Steps 1 to 3
 * come only from the proxy's per-layer outcomes (or "Recorded" for the
 * replayed example). Step 4 comes from the Workbench checks, step 5 from
 * the developer's decision. Nothing is shown that did not happen.
 */
import type { AdviseResponse, LayerOutcome, StepStatus } from "@aegis/advisor-proxy/contract";
import type { Layer4Report } from "../checks/checks";

/** "agent" is a draft from the bring-your-own-key assistant, which never goes through the advisor proxy. */
export type RunKind = "live" | "simulated" | "recorded" | "agent";
export type Disposition = "ACCEPT" | "MODIFY" | "REJECT";

export interface StepView {
  step: 1 | 2 | 3 | 4 | 5;
  title: string;
  status: StepStatus;
  /** Plain reason after the status word. Empty when the status says it all. */
  detail: string;
}

export const STEP_TITLES = [
  "Bedrock Guardrail",
  "Server proxy, model lock and limits",
  "XML isolation and strict schema",
  "Deterministic checks veto",
  "Human decision",
] as const;

export interface StepperInput {
  advisor: { phase: "idle" } | { phase: "running" } | { phase: "done"; response: AdviseResponse; runKind: RunKind };
  layer4: { phase: "idle" } | { phase: "running" } | { phase: "done"; report: Layer4Report };
  decision: Disposition | null;
  editing: boolean;
}

const PROXY_DETAIL: Readonly<Record<string, string>> = {
  guardrail_intervened: "by the Guardrail",
  timed_out: "timed out",
  service_error: "the model service returned an error",
  request_limit: "request limit reached",
  duplicate_in_progress: "the same request is still running",
  daily_limit: "daily limit reached",
  idempotency_conflict: "request rejected",
};

const proxyDetail = (outcome: LayerOutcome): string => {
  if (outcome.status === "Not reached" || outcome.status === "Skipped (simulated)" || outcome.status === "Passed") return "";
  const known = PROXY_DETAIL[outcome.code];
  if (known) return known;
  if (outcome.layer === 2) return "request rejected";
  if (outcome.layer === 3) return "reply failed the format check";
  return "";
};

export const deriveSteps = ({ advisor, layer4, decision, editing }: StepperInput): StepView[] => {
  const steps: StepView[] = [];
  for (const layer of [1, 2, 3] as const) {
    const title = STEP_TITLES[layer - 1] ?? "";
    if (advisor.phase === "idle") steps.push({ step: layer, title, status: "Not reached", detail: "" });
    else if (advisor.phase === "running") steps.push({ step: layer, title, status: "Running", detail: "the advisor is working" });
    else if (advisor.runKind === "recorded") {
      steps.push({ step: layer, title, status: "Recorded", detail: "replayed example, not a live AI call" });
    } else if (advisor.runKind === "agent") {
      steps.push({ step: layer, title, status: "Not reached", detail: "not used: drafted by your own model in the browser" });
    } else {
      const outcome = advisor.response.layers.find((l) => l.layer === layer) ?? { layer, status: "Not reached" as const, code: "not_reached" };
      steps.push({ step: layer, title, status: outcome.status, detail: proxyDetail(outcome) });
    }
  }

  const title4 = STEP_TITLES[3];
  const hasCandidate = advisor.phase === "done" && advisor.response.candidate !== undefined;
  if (!hasCandidate || layer4.phase === "idle") steps.push({ step: 4, title: title4, status: "Not reached", detail: "" });
  else if (layer4.phase === "running") steps.push({ step: 4, title: title4, status: "Running", detail: "checking the draft" });
  else {
    const { report } = layer4;
    if (report.vetoReasons.length > 0) {
      steps.push({ step: 4, title: title4, status: "Blocked", detail: `vetoed because ${report.vetoReasons.join("; ")}` });
    } else if (report.checkResult === "CHECKS_PASSED") {
      steps.push({ step: 4, title: title4, status: "Passed", detail: "every check passed" });
    } else if (report.checkResult === "CHECKS_FAILED") {
      steps.push({ step: 4, title: title4, status: "Failed", detail: report.problems.join("; ") });
    } else {
      steps.push({ step: 4, title: title4, status: "Blocked", detail: `checks incomplete: ${report.problems.join("; ")}` });
    }
  }

  const title5 = STEP_TITLES[4];
  if (!hasCandidate) steps.push({ step: 5, title: title5, status: "Not reached", detail: "" });
  else if (editing) steps.push({ step: 5, title: title5, status: "Running", detail: "editing; the checks must run again before Accept" });
  else if (decision === "ACCEPT") steps.push({ step: 5, title: title5, status: "Passed", detail: "accepted by you" });
  else if (decision === "REJECT") steps.push({ step: 5, title: title5, status: "Blocked", detail: "rejected by you" });
  else steps.push({ step: 5, title: title5, status: "Running", detail: "waiting for your decision" });
  return steps;
};
