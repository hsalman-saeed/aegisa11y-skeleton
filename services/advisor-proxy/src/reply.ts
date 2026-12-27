/**
 * Layer 3, output side: take exactly one JSON object from the model text,
 * validate it with a strict schema that rejects unknown keys, and check
 * that every edit applies to the submitted code. Anything else is
 * discarded. A passing draft is always tagged UNVERIFIED.
 */
import { z } from "zod";
import { WCAG_CRITERIA, applyPatch, type AdviseRequest, type Candidate } from "./contract.ts";
import { MAX_MODEL_REPLY_CHARS } from "./limits.ts";

export const CandidateSchema = z.strictObject({
  patch: z
    .array(
      z.strictObject({
        file: z.enum(["tsx", "css"]),
        find: z.string().min(1).max(4_000),
        replace: z.string().max(8_000),
      }),
    )
    .min(1)
    .max(10),
  explanation: z.string().trim().min(1).max(1_200),
  wcagCriteria: z.array(z.enum(WCAG_CRITERIA)).min(1).max(6),
  limitations: z.string().trim().min(1).max(600),
  imageObservations: z.string().trim().min(1).max(600).optional(),
});

/**
 * Returns the only top-level JSON object in the text, or null when there
 * is none, more than one, or an unbalanced one. Braces inside JSON strings
 * are ignored.
 */
export const extractSingleJsonObject = (text: string): string | null => {
  const objects: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (depth > 0 && inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (depth > 0 && ch === '"') {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}") {
      if (depth === 0) return null;
      depth -= 1;
      if (depth === 0) objects.push(text.slice(start, i + 1));
    }
  }
  if (depth !== 0 || objects.length !== 1) return null;
  return objects[0] ?? null;
};

export type ReplyCheck = { ok: true; candidate: Candidate } | { ok: false; code: string; detail?: string };

/**
 * Escapes raw control characters (newlines, tabs and the like) that a model
 * writes inside JSON string values, which strict JSON forbids. Nothing
 * outside string values is changed, so no structure can be invented.
 */
export const escapeControlCharsInStrings = (json: string): string => {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of json) {
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      else if (ch < " ") {
        out += ch === "\n" ? "\\n" : ch === "\r" ? "\\r" : ch === "\t" ? "\\t" : `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`;
        continue;
      }
    } else if (ch === '"') inString = true;
    out += ch;
  }
  return out;
};

/**
 * Quotes bare WCAG criterion numbers such as 1.3.1 written outside a string.
 * A token with two dots is never valid JSON, so this cannot change the
 * meaning of a valid reply; the strict schema still checks every value.
 */
export const quoteBareCriteria = (json: string): string => {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i += 1) {
    const ch = json[i] ?? "";
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      out += ch;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    const token = /^\d{1,2}\.\d{1,2}\.\d{1,2}(?![\d.])/.exec(json.slice(i, i + 9));
    if (token && !/[\w.]/.test(json[i - 1] ?? "")) {
      out += `"${token[0]}"`;
      i += token[0].length - 1;
      continue;
    }
    out += ch;
  }
  return out;
};

/** A parse error reduced to its kind and position. Quoted snippets of the reply are removed. */
export const describeParseError = (error: unknown): string =>
  (error instanceof Error ? error.message : "parse error")
    .replace(/"(?:[^"\\]|\\.)*"/g, '"…"')
    .replace(/'(?:[^'\\]|\\.)*'/g, "'…'")
    .slice(0, 120);

export const parseModelReply = (text: string, request: AdviseRequest): ReplyCheck => {
  if (text.length === 0 || text.length > MAX_MODEL_REPLY_CHARS) return { ok: false, code: "reply_size" };
  const json = extractSingleJsonObject(text);
  if (json === null) return { ok: false, code: "not_one_json_object" };
  let value: unknown;
  try {
    value = JSON.parse(quoteBareCriteria(escapeControlCharsInStrings(json)));
  } catch (error) {
    return { ok: false, code: "invalid_json", detail: describeParseError(error) };
  }
  const parsed = CandidateSchema.safeParse(value);
  if (!parsed.success) {
    // Field paths and issue codes only, never values.
    const detail = parsed.error.issues
      .slice(0, 4)
      .map((issue) => `${issue.path.join(".") || "(root)"}:${issue.code}`)
      .join(", ");
    return { ok: false, code: "schema_mismatch", detail: detail.slice(0, 160) };
  }
  const data = parsed.data;
  if (data.imageObservations !== undefined && !request.image) return { ok: false, code: "image_claim_without_image" };
  const applied = applyPatch({ tsx: request.tsx, css: request.css ?? "" }, data.patch);
  if (!applied.ok) return { ok: false, code: "patch_does_not_apply" };
  return {
    ok: true,
    candidate: {
      status: "UNVERIFIED",
      patch: data.patch.map((e) => ({ file: e.file, find: e.find, replace: e.replace })),
      explanation: data.explanation,
      wcagCriteria: [...new Set(data.wcagCriteria)],
      limitations: data.limitations,
      ...(data.imageObservations !== undefined ? { imageObservations: data.imageObservations } : {}),
    },
  };
};
