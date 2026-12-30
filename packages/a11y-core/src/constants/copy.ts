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
export const NOVA_CREDIT = "The AI advisor uses Amazon Nova Pro on Amazon Bedrock.";
export const CATCH_LOG_EMPTY =
  "No entries yet. Only real catches, each linked to the commit that fixed it, are listed here.";

// Workbench accessibility assistant (an open agent network that runs in the browser
// with the developer's own AI provider key). Kept apart from the guarded advisor.
export const ADVISOR_PATH_LABEL = "Try without a key: the guarded AI fix advisor. This site pays for it, with daily limits.";
export const AGENT_PATH_LABEL =
  "Bring your own key: the accessibility assistant, an open agent network that runs in your browser.";
export const AGENT_DATA_NOTICE =
  "Your messages, and the code and findings the assistant reads, go to the AI provider you choose in the assistant's settings. Your provider key is saved in this browser. You confirm Accept before it is recorded.";
export const AGENT_SAFETY_NOTE =
  "The assistant's drafts go through the same deterministic checks and your own Accept decision as the advisor's drafts. The advisor's server-side guardrail, model lock and limits do not apply to the assistant.";
export const AGENT_GREETING =
  "I can read the code in the Workbench editor, run the drift and render-safety checks, explain findings and draft a fix for you to review. I cannot change your files.";
export const AGENT_STATUS_CONNECTING =
  "Connecting the assistant. If this message stays, the assistant could not load. The rest of the Workbench still works.";
export const AGENT_STATUS_NEEDS_KEY = "The assistant needs your AI provider key. Add it in AI model settings below.";
export const AGENT_STATUS_READY = "Assistant connected to this Workbench.";
export const AGENT_STATUS_FAILED = "The assistant could not load. The rest of the Workbench still works.";
export const AGENT_STATUS_OFF = "The assistant is not loaded in this view.";
export const AGENT_DRAFT_HEADING = "AI draft from your own model";
export const AGENT_DRAFT_LIMITATIONS =
  "Drafted by the AI model you chose, in your browser. It is unverified until the deterministic checks pass and you decide.";
export const AGENT_PAGE_MISSING = "Open the Workbench main page first, then ask again.";
export const AGENT_EDITOR_EMPTY = "The editor is empty. Paste a component or pick a preset first.";
export const AGENT_BUSY = "The Workbench is still checking a draft. Wait for it to finish, then ask again.";
export const AGENT_NO_DRAFT = "There is no draft to accept. Draft a fix first.";
export const AGENT_DRAFT_CHANGED = "The draft on the page has changed. Read the findings again and use the current preview ID.";
export const AGENT_DRAFT_EDITING = "The developer is editing the draft. The checks must run again on the edit first.";
export const AGENT_ALREADY_DECIDED = "A decision was already recorded for this draft.";
export const AGENT_ACCEPT_LOCKED =
  "Accept is locked: the deterministic checks did not pass, or the draft has a canary marker, outside address or script.";
export const ACCEPT_DIALOG = {
  title: "Accept this AI draft?",
  sentence:
    "This records Accept for the draft below in this browser's audit log. It does not change any file in your project: copy the code yourself. The automated checks passed, but they cover only part of accessibility, so test by hand too.",
  confirm: "Record Accept",
  decline: "Keep reviewing",
} as const;
export const SNIPPET_AUDIT_LIMITS =
  "Only the HTML you sent was checked, without your page's styles or scripts. Colour contrast, target size and reflow need a check on the real page, and some results need a person to review them.";
export const SNIPPET_TOO_LONG = `The HTML snippet must be ${MAX_SNIPPET_CHARS.toLocaleString("en-US")} characters or fewer.`;
export const SNIPPET_AUDIT_UNAVAILABLE = "The HTML check needs a browser. It could not run here.";
export const AGENT_CHAT_LABELS = {
  input: "Message to the accessibility assistant",
  you: "You:",
  assistant: "Assistant:",
  deleted: "Setup deleted. Its key was cleared from this tab, and the page reloaded so it is no longer used.",
  agentState: "State: {state}.",
  closeDialog: "Close",
} as const;
