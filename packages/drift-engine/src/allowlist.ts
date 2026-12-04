/**
 * Validates drift-allowlist.json. Every entry must name the rule, the
 * path and the line it excuses, and give a non-empty reason.
 */
import { RULE_SLUGS, type RuleSlug } from "../fixtures/rule-slugs.ts";
import type { AllowlistEntry } from "./analyze.ts";

export type AllowlistResult = { ok: true; entries: AllowlistEntry[] } | { ok: false; errors: string[] };

const isRule = (value: unknown): value is RuleSlug => typeof value === "string" && (RULE_SLUGS as readonly string[]).includes(value);

export const parseAllowlist = (json: unknown): AllowlistResult => {
  const list = Array.isArray(json) ? json : typeof json === "object" && json !== null ? (json as { entries?: unknown }).entries : undefined;
  if (!Array.isArray(list)) return { ok: false, errors: ['The allowlist must be an array or an object with an "entries" array.'] };
  const errors: string[] = [];
  const entries: AllowlistEntry[] = [];
  list.forEach((raw: unknown, index) => {
    const at = `Entry ${index + 1}`;
    if (typeof raw !== "object" || raw === null) {
      errors.push(`${at} is not an object.`);
      return;
    }
    const e = raw as Record<string, unknown>;
    const keys = Object.keys(e).sort().join(",");
    if (keys !== "line,path,reason,rule") errors.push(`${at} must have exactly rule, path, line and reason.`);
    if (!isRule(e["rule"])) errors.push(`${at} has an unknown rule.`);
    if (typeof e["path"] !== "string" || e["path"].length === 0 || e["path"].includes("\\")) errors.push(`${at} needs a forward-slash path.`);
    if (typeof e["line"] !== "number" || !Number.isInteger(e["line"]) || e["line"] < 1) errors.push(`${at} needs a positive whole line number.`);
    if (typeof e["reason"] !== "string" || e["reason"].trim().length < 10) errors.push(`${at} needs a reason of at least 10 characters.`);
    if (errors.length === 0 && isRule(e["rule"])) {
      entries.push({ rule: e["rule"], path: String(e["path"]), line: Number(e["line"]), reason: String(e["reason"]) });
    }
  });
  return errors.length > 0 ? { ok: false, errors } : { ok: true, entries };
};
