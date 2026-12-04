import { describe, expect, it } from "vitest";
import {
  ACCOMMODATION_OPTIONS,
  APPOINTMENT_TYPES,
  CLINICS,
  INTERPRETER_LANGUAGES,
  PRACTITIONERS,
  SLOTS,
  buildSlots,
} from "./clinic-fixtures";

// Terms are assembled from parts so this file does not itself contain them.
const restrictedTerms = [
  ["diag", "nosis"],
  ["symp", "tom"],
  ["prescrip", "tion"],
  ["medica", "tion"],
  ["dos", "age"],
  ["medical ", "history"],
  ["tri", "age"],
  ["clinical ", "note"],
  ["icd", "-10"],
  ["blood ", "pressure"],
].map((parts) => parts.join(""));

describe("clinic fixtures", () => {
  it("contain no restricted health terms", () => {
    const text = JSON.stringify({
      CLINICS,
      PRACTITIONERS,
      APPOINTMENT_TYPES,
      ACCOMMODATION_OPTIONS,
      INTERPRETER_LANGUAGES,
    }).toLowerCase();
    for (const term of restrictedTerms) {
      expect(text.includes(term), `found restricted term: ${term}`).toBe(false);
    }
  });

  it("every practitioner belongs to a known clinic and speaks at least one language", () => {
    const clinicIds = new Set(CLINICS.map((c) => c.id));
    for (const practitioner of PRACTITIONERS) {
      expect(clinicIds.has(practitioner.clinicId)).toBe(true);
      expect(practitioner.languages.length).toBeGreaterThan(0);
    }
  });

  it("every slot references a real practitioner at the matching clinic", () => {
    const byId = new Map(PRACTITIONERS.map((p) => [p.id, p]));
    for (const slot of SLOTS) {
      const practitioner = byId.get(slot.practitionerId);
      expect(practitioner).toBeDefined();
      expect(practitioner?.clinicId).toBe(slot.clinicId);
      expect(slot.start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
      expect(Number.isNaN(Date.parse(slot.start))).toBe(false);
    }
  });

  it("slot ids are unique and the list is deterministic", () => {
    const ids = SLOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(buildSlots()).toEqual(SLOTS);
  });

  it("some slots are taken and most are available", () => {
    const taken = SLOTS.filter((s) => !s.available).length;
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThan(SLOTS.length / 2);
  });

  it("appointment types are administrative and have positive durations", () => {
    expect(APPOINTMENT_TYPES.length).toBeGreaterThan(0);
    for (const type of APPOINTMENT_TYPES) {
      expect(type.durationMinutes).toBeGreaterThan(0);
    }
  });

  it("only the spoken-language interpreter asks for a language", () => {
    const needsLanguage = ACCOMMODATION_OPTIONS.filter((o) => o.needsLanguage).map((o) => o.id);
    expect(needsLanguage).toEqual(["interpreter"]);
    expect(INTERPRETER_LANGUAGES.length).toBeGreaterThan(0);
  });
});
