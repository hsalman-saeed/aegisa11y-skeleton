/**
 * Server-side limits. They are enforced here only; any limit a client
 * sends is never read. Input size limits come from the shared foundation.
 */
export { MAX_IMAGE_BYTES, MAX_SNIPPET_CHARS } from "@aegis/a11y-core/limits";

/** Output token cap set on every model call. */
export const MAX_OUTPUT_TOKENS = 1024;
/** Per-visitor requests in any rolling 60 seconds. */
export const PER_CLIENT_PER_MINUTE = 5;
/** Per-visitor requests per UTC day. */
export const PER_CLIENT_PER_DAY = 30;
/** Model calls per UTC day across all visitors. The real cost control. */
export const GLOBAL_PER_DAY = 200;
/** Fallback store only: model calls per UTC hour across all visitors (8 x 24 = 192, under the daily cap). */
export const GLOBAL_PER_HOUR_FALLBACK = 8;
/** Model call timeout. */
export const MODEL_TIMEOUT_MS = 30_000;
/** How long an idempotency key and its stored reply are kept. */
export const IDEMPOTENCY_TTL_SECONDS = 600;
/** How long a hashed visitor key and its counters are kept. */
export const CLIENT_KEY_TTL_SECONDS = 86_400;
/** Largest accepted finding message. */
export const MAX_FINDING_MESSAGE_CHARS = 500;
/** Largest model reply text the proxy will try to parse. */
export const MAX_MODEL_REPLY_CHARS = 16_000;

export const MINUTE_MS = 60_000;
