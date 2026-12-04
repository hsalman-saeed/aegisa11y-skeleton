import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  STORAGE_KEYS,
  type StorageLike,
  clearSurfaceData,
  createDraftStorage,
} from "./storage";
import { DRAFT_EXPIRY_DAYS } from "../constants/limits";

class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  raw(key: string): string | undefined {
    return this.map.get(key);
  }
}

class FullStorage extends MemoryStorage {
  override setItem(): void {
    const error = new Error("full");
    error.name = "QuotaExceededError";
    throw error;
  }
}

const DAY = 86_400_000;
const fixedClock = (iso: string) => {
  let current = new Date(iso);
  return {
    now: () => current,
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms);
    },
  };
};

describe("draft storage", () => {
  it("round-trips data inside a versioned envelope", () => {
    const memory = new MemoryStorage();
    const clock = fixedClock("2026-12-04T10:00:00.000Z");
    const store = createDraftStorage(memory, clock.now);
    expect(store.write(STORAGE_KEYS.civicDraft, { step: 2 })).toBe("ok");

    const envelope = JSON.parse(memory.raw(STORAGE_KEYS.civicDraft) ?? "{}");
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.savedAt).toBe("2026-12-04T10:00:00.000Z");
    expect(envelope.expiresAt).toBe("2026-12-11T10:00:00.000Z");

    expect(store.read(STORAGE_KEYS.civicDraft)).toEqual({
      status: "ok",
      data: { step: 2 },
      savedAt: "2026-12-04T10:00:00.000Z",
    });
  });

  it("drafts expire after the configured number of days and are removed", () => {
    const memory = new MemoryStorage();
    const clock = fixedClock("2026-12-04T10:00:00.000Z");
    const store = createDraftStorage(memory, clock.now);
    store.write(STORAGE_KEYS.clinicDraft, { slot: "x" });

    clock.advance(DRAFT_EXPIRY_DAYS * DAY - 1);
    expect(store.read(STORAGE_KEYS.clinicDraft).status).toBe("ok");

    clock.advance(1);
    expect(store.read(STORAGE_KEYS.clinicDraft).status).toBe("expired");
    expect(memory.raw(STORAGE_KEYS.clinicDraft)).toBeUndefined();
  });

  it("records and preferences do not expire", () => {
    const memory = new MemoryStorage();
    const clock = fixedClock("2026-12-04T10:00:00.000Z");
    const store = createDraftStorage(memory, clock.now);
    store.write(STORAGE_KEYS.civicReports, []);
    clock.advance(365 * DAY);
    expect(store.read(STORAGE_KEYS.civicReports).status).toBe("ok");
  });

  it("discards corrupt json safely", () => {
    const memory = new MemoryStorage();
    memory.setItem(STORAGE_KEYS.civicDraft, "{not json");
    const store = createDraftStorage(memory);
    expect(store.read(STORAGE_KEYS.civicDraft).status).toBe("corrupt");
    expect(memory.raw(STORAGE_KEYS.civicDraft)).toBeUndefined();
  });

  it("discards unknown schema versions safely", () => {
    const memory = new MemoryStorage();
    memory.setItem(
      STORAGE_KEYS.civicDraft,
      JSON.stringify({ schemaVersion: 99, savedAt: new Date().toISOString(), expiresAt: null, data: {} }),
    );
    const store = createDraftStorage(memory);
    expect(store.read(STORAGE_KEYS.civicDraft).status).toBe("unknown_version");
    expect(memory.raw(STORAGE_KEYS.civicDraft)).toBeUndefined();
  });

  it("discards data that fails the caller's validator", () => {
    const memory = new MemoryStorage();
    const store = createDraftStorage(memory);
    store.write(STORAGE_KEYS.civicDraft, { step: "two" });
    const isStepDraft = (value: unknown): value is { step: number } =>
      typeof value === "object" && value !== null && typeof (value as { step?: unknown }).step === "number";
    expect(store.read(STORAGE_KEYS.civicDraft, isStepDraft).status).toBe("corrupt");
  });

  it("reports missing keys and unavailable storage", () => {
    expect(createDraftStorage(new MemoryStorage()).read(STORAGE_KEYS.workbenchAudit).status).toBe("missing");
    const none = createDraftStorage(null);
    expect(none.read(STORAGE_KEYS.civicDraft).status).toBe("unavailable");
    expect(none.write(STORAGE_KEYS.civicDraft, {})).toBe("unavailable");
  });

  it("reports a full device instead of throwing", () => {
    const store = createDraftStorage(new FullStorage());
    expect(store.write(STORAGE_KEYS.civicDraft, { a: 1 })).toBe("quota_exceeded");
  });

  it("clear my data removes only the chosen surface", () => {
    const memory = new MemoryStorage();
    const store = createDraftStorage(memory);
    store.write(STORAGE_KEYS.civicDraft, {});
    store.write(STORAGE_KEYS.civicReports, []);
    store.write(STORAGE_KEYS.civicPrefs, {});
    store.write(STORAGE_KEYS.clinicBookings, []);
    store.write(STORAGE_KEYS.workbenchAudit, []);
    memory.setItem("unrelated.key", "keep");

    expect(store.clearSurface("civic")).toBe(3);
    expect(memory.raw(STORAGE_KEYS.civicDraft)).toBeUndefined();
    expect(memory.raw(STORAGE_KEYS.clinicBookings)).toBeDefined();
    expect(memory.raw(STORAGE_KEYS.workbenchAudit)).toBeDefined();
    expect(memory.raw("unrelated.key")).toBe("keep");
    expect(clearSurfaceData(null, "aegis.wb.v1.")).toBe(0);
  });

  it("property: any json-safe value round-trips", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const store = createDraftStorage(new MemoryStorage());
        store.write(STORAGE_KEYS.workbenchPrefs, value);
        const result = store.read(STORAGE_KEYS.workbenchPrefs);
        expect(result.status).toBe("ok");
        if (result.status === "ok") {
          expect(result.data).toEqual(JSON.parse(JSON.stringify(value)));
        }
      }),
      { numRuns: 100 },
    );
  });

  it("has exactly ten keys, all under a known surface prefix", () => {
    const keys = Object.values(STORAGE_KEYS);
    expect(keys).toHaveLength(10);
    for (const key of keys) {
      expect(/^aegis\.(civic|clinic|wb)\.v1\./.test(key)).toBe(true);
    }
  });
});
