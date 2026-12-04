import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  CROCKFORD_ALPHABET,
  ID_PATTERN,
  IdSpaceExhaustedError,
  createIdGenerator,
  isDemoId,
  mulberry32,
} from "./generator";
import { DEFAULT_TEST_SEED } from "./seed";

describe("demo id generator", () => {
  it("uses the 32-character Crockford alphabet without I, L, O or U", () => {
    expect(CROCKFORD_ALPHABET).toHaveLength(32);
    expect(new Set(CROCKFORD_ALPHABET).size).toBe(32);
    for (const banned of ["I", "L", "O", "U"]) {
      expect(CROCKFORD_ALPHABET).not.toContain(banned);
    }
  });

  it("creates civic and clinic ids with the right prefix in random mode", () => {
    const civic = createIdGenerator("civic").next();
    const clinic = createIdGenerator("clinic").next();
    expect(civic.startsWith("DEMO-CIV-")).toBe(true);
    expect(clinic.startsWith("DEMO-CLN-")).toBe(true);
    expect(isDemoId(civic)).toBe(true);
    expect(isDemoId(clinic)).toBe(true);
  });

  it("property: every seeded id matches the format", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), fc.constantFrom("civic" as const, "clinic" as const), (seed, surface) => {
        const generator = createIdGenerator(surface, { seed });
        for (let i = 0; i < 20; i += 1) {
          expect(generator.next()).toMatch(ID_PATTERN);
        }
      }),
      { numRuns: 100 },
    );
  });

  it("property: the same seed gives the same sequence", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const a = createIdGenerator("civic", { seed });
        const b = createIdGenerator("civic", { seed });
        for (let i = 0; i < 10; i += 1) {
          expect(a.next()).toBe(b.next());
        }
      }),
      { numRuns: 100 },
    );
  });

  it("the committed test seed is reproducible", () => {
    const first = createIdGenerator("clinic", { seed: DEFAULT_TEST_SEED }).next();
    const second = createIdGenerator("clinic", { seed: DEFAULT_TEST_SEED }).next();
    expect(first).toBe(second);
  });

  it("avoids ids that already exist", () => {
    const seed = 12345;
    const firstId = createIdGenerator("civic", { seed }).next();
    const existing = new Set([firstId]);
    const next = createIdGenerator("civic", { seed }).next(existing);
    expect(next).not.toBe(firstId);
    expect(next).toMatch(ID_PATTERN);
  });

  it("property: ids drawn against a growing set are unique", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const generator = createIdGenerator("clinic", { seed });
        const seen = new Set<string>();
        for (let i = 0; i < 200; i += 1) {
          seen.add(generator.next(seen));
        }
        expect(seen.size).toBe(200);
      }),
      { numRuns: 50 },
    );
  });

  it("stops with a clear error when no unique id can be found", () => {
    const everythingTaken = { has: () => true };
    expect(() => createIdGenerator("civic", { seed: 1 }).next(everythingTaken)).toThrow(
      IdSpaceExhaustedError,
    );
  });

  it("mulberry32 stays inside [0, 1)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (seed) => {
        const next = mulberry32(seed);
        for (let i = 0; i < 50; i += 1) {
          const value = next();
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThan(1);
        }
      }),
      { numRuns: 100 },
    );
  });
});
