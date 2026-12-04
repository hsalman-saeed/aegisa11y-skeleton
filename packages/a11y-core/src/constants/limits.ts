/**
 * Single source of truth for limits that also appear in user-facing copy.
 * Copy must read these values instead of repeating the numbers.
 */

/** Maximum characters for each pasted component (TSX) or style (CSS) snippet. */
export const MAX_SNIPPET_CHARS = 20_000;

/** Maximum size of an attached screenshot, in bytes (1 MB). */
export const MAX_IMAGE_BYTES = 1_048_576;

/** Saved form drafts are discarded after this many days. */
export const DRAFT_EXPIRY_DAYS = 7;

/** Civic report: maximum characters for the location text. */
export const LOCATION_MAX_CHARS = 200;

/** Civic report: maximum characters for the description. */
export const DESCRIPTION_MAX_CHARS = 1_000;

/** Clinic booking: maximum characters for the "other access need" note. */
export const ACCESS_NOTE_MAX_CHARS = 200;

/** Clinic booking: how long a selected time is held, in minutes. */
export const SLOT_HOLD_MINUTES = 10;

/** Accepted screenshot formats. */
export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg"] as const;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export const DRAFT_EXPIRY_MS = DRAFT_EXPIRY_DAYS * MS_PER_DAY;
export const SLOT_HOLD_MS = SLOT_HOLD_MINUTES * MS_PER_MINUTE;
