/**
 * Validates an advise request before anything else happens. The schema is
 * strict: unknown keys (including any client-sent limit) are rejected.
 */
import { z } from "zod";
import type { AdviseRequest } from "./contract.ts";
import { checkImage } from "./image.ts";
import { MAX_FINDING_MESSAGE_CHARS, MAX_SNIPPET_CHARS } from "./limits.ts";
import { findSecrets } from "./secret-patterns.ts";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const AdviseRequestSchema = z.strictObject({
  idempotencyKey: z.string().regex(UUID_V4),
  finding: z.strictObject({
    rule: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    message: z.string().min(1).max(MAX_FINDING_MESSAGE_CHARS),
    wcag: z.string().regex(/^[0-9., ]{1,40}$/).optional(),
  }),
  tsx: z.string().min(1).max(MAX_SNIPPET_CHARS),
  css: z.string().max(MAX_SNIPPET_CHARS).optional(),
  image: z
    .strictObject({
      mime: z.enum(["image/png", "image/jpeg"]),
      base64: z.string().min(1),
    })
    .optional(),
  simulate: z.boolean().optional(),
});

export type RequestCheck =
  | { ok: true; request: AdviseRequest; image: Uint8Array | null }
  | { ok: false; code: "bad_shape" | "bad_image" | "secret_detected" };

/** Shape, sizes, image signature and secret patterns. Never echoes input back. */
export const checkAdviseRequest = (body: unknown): RequestCheck => {
  const parsed = AdviseRequestSchema.safeParse(body);
  if (!parsed.success) return { ok: false, code: "bad_shape" };
  const data = parsed.data;
  let image: Uint8Array | null = null;
  if (data.image) {
    const checked = checkImage(data.image.mime, data.image.base64);
    if (!checked.ok) return { ok: false, code: "bad_image" };
    image = checked.bytes;
  }
  const text = [data.tsx, data.css ?? "", data.finding.message].join("\n");
  if (findSecrets(text).length > 0) return { ok: false, code: "secret_detected" };
  const request: AdviseRequest = {
    idempotencyKey: data.idempotencyKey.toLowerCase(),
    finding: {
      rule: data.finding.rule,
      message: data.finding.message,
      ...(data.finding.wcag !== undefined ? { wcag: data.finding.wcag } : {}),
    },
    tsx: data.tsx,
    ...(data.css !== undefined ? { css: data.css } : {}),
    ...(data.image ? { image: { mime: data.image.mime, base64: data.image.base64 } } : {}),
    ...(data.simulate !== undefined ? { simulate: data.simulate } : {}),
  };
  return { ok: true, request, image };
};
