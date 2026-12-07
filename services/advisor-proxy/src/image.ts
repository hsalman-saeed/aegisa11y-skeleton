/**
 * Image checks shared by the proxy and the Workbench: allowed type, real
 * file signature and size. Pure, with no platform APIs beyond `atob`.
 */
import { MAX_IMAGE_BYTES } from "@aegis/a11y-core/limits";

export type ImageMime = "image/png" | "image/jpeg";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** True when the bytes start with the signature of the stated type. */
export const hasImageSignature = (bytes: Uint8Array, mime: ImageMime): boolean => {
  const signature = mime === "image/png" ? PNG_SIGNATURE : JPEG_SIGNATURE;
  return bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);
};

/** Largest base64 length that can decode to an allowed image. */
export const MAX_IMAGE_BASE64_CHARS = Math.ceil(MAX_IMAGE_BYTES / 3) * 4;

export type ImageCheck = { ok: true; bytes: Uint8Array } | { ok: false; problem: "type" | "encoding" | "size" | "signature" };

export const decodeBase64 = (base64: string): Uint8Array | null => {
  if (base64.length % 4 !== 0 || !BASE64.test(base64)) return null;
  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/** Validates a base64 image of a stated type against the type, size and signature rules. */
export const checkImage = (mime: string, base64: string): ImageCheck => {
  if (mime !== "image/png" && mime !== "image/jpeg") return { ok: false, problem: "type" };
  if (base64.length > MAX_IMAGE_BASE64_CHARS) return { ok: false, problem: "size" };
  const bytes = decodeBase64(base64);
  if (!bytes) return { ok: false, problem: "encoding" };
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return { ok: false, problem: "size" };
  if (!hasImageSignature(bytes, mime)) return { ok: false, problem: "signature" };
  return { ok: true, bytes };
};
