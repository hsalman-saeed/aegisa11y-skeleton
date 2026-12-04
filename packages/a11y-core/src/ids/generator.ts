/**
 * Synthetic demo identifiers for civic tracking IDs and clinic booking
 * references. IDs carry a visible demo prefix and no personal data.
 *
 * Format: DEMO-CIV-XXXX or DEMO-CLN-XXXX, where each X is a Crockford
 * base32 character (no I, L, O or U).
 */

export const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CODE_LENGTH = 4;
export const MAX_ATTEMPTS = 64;

export type IdSurface = "civic" | "clinic";

export const ID_PREFIX: Readonly<Record<IdSurface, string>> = {
  civic: "DEMO-CIV-",
  clinic: "DEMO-CLN-",
};

export const ID_PATTERN = /^DEMO-(CIV|CLN)-[0-9A-HJKMNP-TV-Z]{4}$/;

/** Anything that can answer "is this ID already taken?". */
export interface IdLookup {
  has(id: string): boolean;
}

/** Returns an integer in the range 0 to 31. */
export type IndexSource = () => number;

/** Small, fast, deterministic PRNG returning values in [0, 1). */
export const mulberry32 = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

const seededIndexSource = (seed: number): IndexSource => {
  const next = mulberry32(seed);
  return () => Math.floor(next() * CROCKFORD_ALPHABET.length);
};

/** 256 is a multiple of 32, so masking a random byte gives an unbiased index. */
const cryptoIndexSource = (): IndexSource => {
  const buffer = new Uint8Array(1);
  return () => {
    globalThis.crypto.getRandomValues(buffer);
    return (buffer[0] ?? 0) & 31;
  };
};

export interface IdGeneratorOptions {
  /** When set, the generator is deterministic (test and benchmark mode). */
  seed?: number;
}

export interface IdGenerator {
  /** Returns a new ID that `existing` does not already contain. */
  next(existing?: IdLookup): string;
}

export class IdSpaceExhaustedError extends Error {
  constructor(surface: IdSurface) {
    super(`Could not create a unique ${surface} demo ID after ${MAX_ATTEMPTS} attempts.`);
    this.name = "IdSpaceExhaustedError";
  }
}

export const createIdGenerator = (
  surface: IdSurface,
  options: IdGeneratorOptions = {},
): IdGenerator => {
  const indexSource =
    options.seed === undefined ? cryptoIndexSource() : seededIndexSource(options.seed);
  const prefix = ID_PREFIX[surface];

  const candidate = (): string => {
    let code = "";
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += CROCKFORD_ALPHABET.charAt(indexSource());
    }
    return prefix + code;
  };

  return {
    next(existing) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
        const id = candidate();
        if (!existing?.has(id)) {
          return id;
        }
      }
      throw new IdSpaceExhaustedError(surface);
    },
  };
};

export const isDemoId = (value: string): boolean => ID_PATTERN.test(value);
