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

export type ReplyCheck = { ok: true; candidate: Candidate } | { ok: false; code: string };

export const parseModelReply = (text: string, request: AdviseRequest): ReplyCheck => {
  if (text.length === 0 || text.length > MAX_MODEL_REPLY_CHARS) return { ok: false, code: "reply_size" };
  const json = extractSingleJsonObject(text);
  if (json === null) return { ok: false, code: "not_one_json_object" };
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return { ok: false, code: "invalid_json" };
  }
  const parsed = CandidateSchema.safeParse(value);
  if (!parsed.success) return { ok: false, code: "schema_mismatch" };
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
