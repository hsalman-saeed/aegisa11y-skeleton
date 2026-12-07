/**
 * Approved user-facing copy. Every surface renders from here so wording
 * cannot drift between the portals, the Workbench and the README.
 */
import {
  ACCESS_NOTE_MAX_CHARS,
  DESCRIPTION_MAX_CHARS,
  DRAFT_EXPIRY_DAYS,
  LOCATION_MAX_CHARS,
  MAX_IMAGE_BYTES,
  MAX_SNIPPET_CHARS,
  SLOT_HOLD_MINUTES,
} from "./limits";

export const AUTOMATION_CEILING =
  "Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.";

export const UNRESTRICTED_FEATURES_NOTE =
  "Every feature works without limits. Only live AI calls are capped to protect shared credits.";

export const SYNTHETIC_DATA_BANNER =
  "Demo service with made-up data. Do not enter real personal information.";

export const NON_DIAGNOSTIC_NOTICE =
  "This is an administrative booking demo. It does not give medical advice and does not ask about symptoms.";

export const URGENT_HAZARD_NOTICE =
  "If someone is in danger now, contact your local emergency services. This demo does not send reports anywhere.";

export const NOT_LEGAL_ADVICE =
  "This project is not legal advice and does not certify accessibility conformance.";

export const AI_NOTICE =
  "The AI advisor drafts fixes. It never decides what passes. Automated checks and you do.";

export const AI_DRAFT_LABEL =
  "AI-generated draft. It has not passed checks yet. It may be wrong.";

export const RECORDED_EXAMPLE_LABEL = "Recorded example, not a live AI call";

export const STORAGE_UNAVAILABLE = "Your progress cannot be saved on this device.";
export const DRAFT_RESTORED = "Your saved progress has been restored.";
export const DRAFT_DISCARDED =
  "We could not restore your saved progress, so we started a new form.";
export const DATA_CLEARED = "Your data on this device has been cleared.";
export const RECORD_SAVED_ON_DEVICE = "Saved on this device only. Nothing was sent anywhere.";
export const RECORD_NOT_SAVED =
  "This could not be saved on this device, so write down the reference now. Nothing was sent anywhere.";

export const draftKeptForDays = (): string =>
  `Saved drafts are kept on this device for ${DRAFT_EXPIRY_DAYS} days.`;

export const slotHeldNotice = (): string =>
  `Your time is held for ${SLOT_HOLD_MINUTES} minutes.`;

export const holdExpiredNotice = (): string =>
  "Your held time has expired. Please choose a time again.";

export const SLOT_JUST_TAKEN = "That time was just taken. Please choose another time.";

export const characterCounter = (used: number, max: number): string =>
  `${used.toLocaleString("en-US")} of ${max.toLocaleString("en-US")} characters`;

export const locationCounter = (used: number): string =>
  characterCounter(used, LOCATION_MAX_CHARS);
export const descriptionCounter = (used: number): string =>
  characterCounter(used, DESCRIPTION_MAX_CHARS);
export const accessNoteCounter = (used: number): string =>
  characterCounter(used, ACCESS_NOTE_MAX_CHARS);
export const snippetCounter = (used: number): string =>
  characterCounter(used, MAX_SNIPPET_CHARS);

export const imageLimitMessage = (): string =>
  `Images must be PNG or JPEG and ${MAX_IMAGE_BYTES / 1_048_576} MB or smaller.`;

/** The nine advisor availability reasons and their exact banner copy. */
export const ADVISOR_REASONS = [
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

export type AdvisorReason = (typeof ADVISOR_REASONS)[number];

export const advisorReasonCopy = (
  reason: AdvisorReason,
  retryAfterSeconds?: number,
): string => {
  switch (reason) {
    case "not_configured":
      return "AI advisor unavailable: the advisor is not set up on this site. All checks below still work.";
    case "unavailable":
      return "AI advisor unavailable: the service could not be reached. All checks below still work.";
    case "rate_limited":
      return `AI advisor paused: you have reached the request limit. Try again in ${retryAfterSeconds ?? 60} seconds.`;
    case "daily_cap_reached":
      return "AI advisor paused: the shared daily limit has been reached. It resets at midnight UTC. All checks below still work.";
    case "timeout":
      return "AI advisor unavailable: the request took too long and was stopped. You can try again.";
    case "guardrail_blocked":
      return "The advisor declined this request.";
    case "validation_failed":
      return "The advisor's reply did not pass our format checks, so it was discarded.";
    case "input_rejected":
      return "This request could not be sent. Remove the flagged content or start a new request.";
    case "simulated_unavailable":
      return "Simulated outage: the AI advisor is switched off for this demo. All checks below still work.";
  }
};

/** Workbench copy. The Workbench is a developer tool, not an application. */
export const WORKBENCH_NAME = "AegisA11y Workbench, a developer tool";
export const SNIPPET_PROMPT = "Paste a component or pick a preset.";
export const findingDetected = (rule: string): string => `Finding detected: ${rule}.`;
export const NO_FINDINGS = "No drift findings in this snippet.";
export const NOT_SAFE_TO_RENDER =
  "Checks could not run on this snippet: it is not safe to render, so it was never run.";
export const CHECKS_PASSED = "Checks passed.";
export const checksFailed = (problems: readonly string[]): string => `Checks failed: ${problems.join("; ")}.`;
export const CHECKS_INCOMPLETE = "Checks could not run on this snippet.";
export const SANDBOX_TIMED_OUT = "The preview took too long and was stopped, so the checks could not finish.";
export const imageAttached = (bytes: number): string =>
  `Image attached (${Math.max(1, Math.round(bytes / 1024)).toLocaleString("en-US")} KB). Only the sandboxed preview is captured.`;
export const CAPTURE_FAILED = "Capture failed, you can upload an image instead.";
export const PERSONAL_DATA_WARNING =
  "This text may contain personal information. Remove it, or confirm it is made up.";
export const SECRET_BLOCKED = "This text looks like a secret key. Remove it before sending.";
export const ADVISOR_WORKING = "The advisor is working...";
export const ADVISOR_AVAILABLE = "AI advisor available. Every draft is checked before you can accept it.";
export const CONFIDENCE_WARNING =
  "The advisor gives no confidence score, and how sure its wording sounds says nothing about whether the draft is right. Only the checks and your review decide.";
export const DECISION_RECORDED = "Your decision was recorded.";
export const ACCEPT_LOCKED =
  "Accept stays off until every check passes and the draft has no canary marker, outside address or script.";
export const RECORDED_EXAMPLE_NOTE =
  "This replays a hand-written adversarial reply in the advisor's reply format. No AI model is called.";
export const KIRO_CREDIT = "Built with Kiro.";
export const NOVA_CREDIT = "The AI advisor uses Amazon Nova Pro on Amazon Bedrock.";
export const CATCH_LOG_EMPTY =
  "No entries yet. Only real catches, each linked to the commit that fixed it, are listed here.";
