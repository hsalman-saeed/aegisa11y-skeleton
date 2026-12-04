/**
 * The civic report as a pure state machine:
 * Draft -> TypeSelected -> DetailsEntered -> Reviewing -> Submitted.
 *
 * Every event is validated. An event that is not allowed in the current
 * phase, or that carries invalid answers, returns the same state object,
 * so nothing changes. Only RESET leaves Submitted.
 */
import { isDemoId } from "@aegis/a11y-core";
import {
  EMPTY_ANSWERS,
  isValid,
  validateDetails,
  validateLocation,
  validateType,
  type DetailsAnswers,
  type LocationAnswers,
  type ReportAnswers,
  type TypeAnswers,
} from "./validation";

export type ReportPhase = "Draft" | "TypeSelected" | "DetailsEntered" | "Reviewing" | "Submitted";

/** The form step a person is on: 1 type, 2 location, 3 description, 4 check answers. */
export type ReportStep = 1 | 2 | 3 | 4;

export interface ReportState {
  phase: ReportPhase;
  step: ReportStep;
  answers: ReportAnswers;
  /** Set only in the Submitted phase. */
  trackingId: string | null;
}

export type ReportEvent =
  | { type: "SAVE_TYPE"; answers: TypeAnswers }
  | { type: "SAVE_LOCATION"; answers: LocationAnswers }
  | { type: "SAVE_DETAILS"; answers: DetailsAnswers }
  | { type: "GO_TO_STEP"; step: ReportStep }
  | { type: "REVIEW" }
  | { type: "SUBMIT"; trackingId: string }
  | { type: "RESTORE"; state: ReportState }
  | { type: "RESET" };

export const INITIAL_REPORT: ReportState = {
  phase: "Draft",
  step: 1,
  answers: EMPTY_ANSWERS,
  trackingId: null,
};

export const typeComplete = (a: ReportAnswers): boolean => isValid(validateType(a));
export const locationComplete = (a: ReportAnswers): boolean => isValid(validateLocation(a));
export const detailsComplete = (a: ReportAnswers): boolean => isValid(validateDetails(a));
export const allComplete = (a: ReportAnswers): boolean => typeComplete(a) && locationComplete(a) && detailsComplete(a);

/** The phase that the answers alone support (before review or submission). */
export const derivePhase = (answers: ReportAnswers): Exclude<ReportPhase, "Reviewing" | "Submitted"> => {
  if (!typeComplete(answers)) return "Draft";
  if (locationComplete(answers) && detailsComplete(answers)) return "DetailsEntered";
  return "TypeSelected";
};

/** The furthest step the answers allow a person to open. */
export const maxReachableStep = (answers: ReportAnswers): ReportStep => {
  if (!typeComplete(answers)) return 1;
  if (!locationComplete(answers)) return 2;
  if (!detailsComplete(answers)) return 3;
  return 4;
};

const afterSave = (state: ReportState, answers: ReportAnswers, nextStep: ReportStep): ReportState => {
  // Editing from the check-answers page returns there while the report is still complete.
  if (state.phase === "Reviewing" && allComplete(answers)) {
    return { ...state, answers, step: 4 };
  }
  const phase = derivePhase(answers);
  const step = Math.min(nextStep, maxReachableStep(answers)) as ReportStep;
  return { ...state, phase, step, answers };
};

export const isReportState = (value: unknown): value is ReportState => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<ReportState>;
  const phases: readonly ReportPhase[] = ["Draft", "TypeSelected", "DetailsEntered", "Reviewing", "Submitted"];
  if (!phases.includes(v.phase as ReportPhase)) return false;
  if (![1, 2, 3, 4].includes(v.step as number)) return false;
  if (typeof v.answers !== "object" || v.answers === null) return false;
  const keys = Object.keys(EMPTY_ANSWERS) as (keyof ReportAnswers)[];
  if (!keys.every((key) => typeof (v.answers as unknown as Record<string, unknown>)[key] === "string")) return false;
  return v.trackingId === null || typeof v.trackingId === "string";
};

/** True when a restored draft is internally consistent with the machine's rules. */
export const isConsistent = (state: ReportState): boolean => {
  if (state.phase === "Submitted") return state.trackingId !== null && isDemoId(state.trackingId) && allComplete(state.answers);
  if (state.trackingId !== null) return false;
  if (state.phase === "Reviewing") return allComplete(state.answers);
  return state.phase === derivePhase(state.answers) && state.step <= maxReachableStep(state.answers);
};

export const reportReducer = (state: ReportState, event: ReportEvent): ReportState => {
  if (event.type === "RESET") return INITIAL_REPORT;
  if (event.type === "RESTORE") {
    return isReportState(event.state) && isConsistent(event.state) && event.state.phase !== "Submitted" ? event.state : state;
  }
  if (state.phase === "Submitted") return state;

  switch (event.type) {
    case "SAVE_TYPE": {
      if (!isValid(validateType(event.answers))) return state;
      const answers = { ...state.answers, ...event.answers };
      return afterSave(state, answers, 2);
    }
    case "SAVE_LOCATION": {
      if (!typeComplete(state.answers) || !isValid(validateLocation(event.answers))) return state;
      const answers = { ...state.answers, ...event.answers };
      return afterSave(state, answers, 3);
    }
    case "SAVE_DETAILS": {
      if (!typeComplete(state.answers) || !locationComplete(state.answers) || !isValid(validateDetails(event.answers))) {
        return state;
      }
      const answers = { ...state.answers, ...event.answers };
      return afterSave(state, answers, 4);
    }
    case "GO_TO_STEP": {
      if (event.step > maxReachableStep(state.answers) || event.step === state.step) return state;
      if (event.step === 4) {
        return allComplete(state.answers) ? { ...state, phase: "Reviewing", step: 4 } : state;
      }
      return { ...state, step: event.step };
    }
    case "REVIEW": {
      if (state.phase === "Reviewing" && state.step === 4) return state;
      return allComplete(state.answers) ? { ...state, phase: "Reviewing", step: 4 } : state;
    }
    case "SUBMIT": {
      if (state.phase !== "Reviewing" || !allComplete(state.answers) || !isDemoId(event.trackingId)) return state;
      if (!event.trackingId.startsWith("DEMO-CIV-")) return state;
      return { ...state, phase: "Submitted", trackingId: event.trackingId };
    }
  }
};
