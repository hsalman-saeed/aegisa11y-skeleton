/**
 * Text checks shared by the proxy (which rejects) and the Workbench (which
 * warns before sending). They return categories only and never echo the
 * matched text, so a finding can be shown or logged without leaking it.
 */

const SECRET_PATTERNS: readonly { category: string; pattern: RegExp }[] = [
  { category: "private key", pattern: new RegExp(["-----BEGIN", "[A-Z ]*", "PRIVATE KEY-----"].join(" ?")) },
  { category: "cloud access key id", pattern: /(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])/ },
  {
    category: "cloud secret key",
    pattern: /aws_?secret_?access_?key["']?\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i,
  },
  { category: "bearer token", pattern: /\bbearer\s+[A-Za-z0-9\-._~+/]{20,}=*/i },
  { category: "code host token", pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { category: "chat token", pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { category: "browser api key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { category: "payment key", pattern: /\b[sr]k_live_[0-9A-Za-z]{16,}\b/ },
  {
    category: "hard-coded credential",
    pattern: /\b(?:api[_-]?key|secret|token|password|passwd)\b["']?\s*[:=]\s*["'][^"'\s]{16,}["']/i,
  },
];

const PERSONAL_PATTERNS: readonly { category: string; pattern: RegExp }[] = [
  { category: "email address", pattern: /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/i },
  { category: "phone number", pattern: /(?<![\w#])\+?\d[\d ().-]{8,}\d(?!\w)/ },
];

const categories = (text: string, patterns: readonly { category: string; pattern: RegExp }[]): string[] =>
  patterns.filter(({ pattern }) => pattern.test(text)).map(({ category }) => category);

/** Categories of likely secrets in the text. Empty when none. */
export const findSecrets = (text: string): string[] => categories(text, SECRET_PATTERNS);

/** Categories of likely personal information in the text. Empty when none. */
export const findPersonalData = (text: string): string[] => categories(text, PERSONAL_PATTERNS);
