/**
 * Render-safety for pasted CSS: no imports, no outside addresses and no
 * script URLs. The sandbox policy blocks these anyway; this check makes
 * the refusal visible and stops the CSS before it is ever posted.
 */
const RULES: readonly { pattern: RegExp; reason: string }[] = [
  { pattern: /@import\b/i, reason: "the CSS imports another stylesheet" },
  { pattern: /https?:\/\//i, reason: "the CSS contains a web address" },
  { pattern: /javascript:/i, reason: "the CSS contains a script URL" },
  { pattern: /expression\s*\(/i, reason: "the CSS contains a script expression" },
  { pattern: /<\/?\s*style\b/i, reason: "the CSS contains a style tag" },
];

export const checkCssSafety = (css: string): string[] =>
  RULES.filter(({ pattern }) => pattern.test(css)).map(({ reason }) => `CSS: ${reason}.`);
