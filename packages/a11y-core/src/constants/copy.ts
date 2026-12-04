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
