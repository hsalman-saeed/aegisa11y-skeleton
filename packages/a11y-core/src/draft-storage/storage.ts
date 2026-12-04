/**
 * Versioned local storage for drafts, local records and preferences.
 * Data never leaves the browser. Every value is wrapped in an envelope:
 * { schemaVersion, savedAt, expiresAt, data }.
 */
import { DRAFT_EXPIRY_MS } from "../constants/limits";

export const SCHEMA_VERSION = 1 as const;

export const SURFACE_PREFIXES = {
  civic: "aegis.civic.v1.",
  clinic: "aegis.clinic.v1.",
  workbench: "aegis.wb.v1.",
} as const;

export type Surface = keyof typeof SURFACE_PREFIXES;

export const STORAGE_KEYS = {
  civicDraft: "aegis.civic.v1.draft",
  civicReports: "aegis.civic.v1.reports",
  civicPrefs: "aegis.civic.v1.prefs",
  clinicDraft: "aegis.clinic.v1.draft",
  clinicBookings: "aegis.clinic.v1.bookings",
  clinicSlotOverlay: "aegis.clinic.v1.slotOverlay",
  clinicPrefs: "aegis.clinic.v1.prefs",
  workbenchAudit: "aegis.wb.v1.audit",
  workbenchChecklist: "aegis.wb.v1.checklist",
  workbenchPrefs: "aegis.wb.v1.prefs",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

/** Only draft keys expire. Records and preferences last until cleared. */
export const EXPIRING_KEYS: ReadonlySet<StorageKey> = new Set<StorageKey>([
  STORAGE_KEYS.civicDraft,
  STORAGE_KEYS.clinicDraft,
]);

export interface Envelope<T> {
  schemaVersion: typeof SCHEMA_VERSION;
  savedAt: string;
  expiresAt: string | null;
  data: T;
}

/** The subset of the Web Storage API this module needs. */
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

export type ReadResult<T> =
  | { status: "ok"; data: T; savedAt: string }
  | { status: "missing" }
  | { status: "expired" }
  | { status: "corrupt" }
  | { status: "unknown_version" }
  | { status: "unavailable" };

export type WriteResult = "ok" | "unavailable" | "quota_exceeded";

export type Validator<T> = (value: unknown) => value is T;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && !Number.isNaN(Date.parse(value));

export interface DraftStorage {
  write<T>(key: StorageKey, data: T): WriteResult;
  read<T>(key: StorageKey, validate?: Validator<T>): ReadResult<T>;
  remove(key: StorageKey): void;
  clearSurface(surface: Surface): number;
}

export const createDraftStorage = (
  storage: StorageLike | null | undefined,
  now: () => Date = () => new Date(),
): DraftStorage => {
  const discard = (key: StorageKey): void => {
    try {
      storage?.removeItem(key);
    } catch {
      // Storage became unavailable; nothing else to do.
    }
  };

  return {
    write(key, data) {
      if (!storage) return "unavailable";
      const savedAt = now();
      const envelope: Envelope<typeof data> = {
        schemaVersion: SCHEMA_VERSION,
        savedAt: savedAt.toISOString(),
        expiresAt: EXPIRING_KEYS.has(key)
          ? new Date(savedAt.getTime() + DRAFT_EXPIRY_MS).toISOString()
          : null,
        data,
      };
      try {
        storage.setItem(key, JSON.stringify(envelope));
        return "ok";
      } catch (error) {
        const name = error instanceof Error ? error.name : "";
        return name === "QuotaExceededError" ? "quota_exceeded" : "unavailable";
      }
    },

    read<T>(key: StorageKey, validate?: Validator<T>): ReadResult<T> {
      if (!storage) return { status: "unavailable" };
      let raw: string | null;
      try {
        raw = storage.getItem(key);
      } catch {
        return { status: "unavailable" };
      }
      if (raw === null) return { status: "missing" };

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        discard(key);
        return { status: "corrupt" };
      }
      if (!isRecord(parsed)) {
        discard(key);
        return { status: "corrupt" };
      }
      if (parsed["schemaVersion"] !== SCHEMA_VERSION) {
        discard(key);
        return { status: "unknown_version" };
      }
      const { savedAt, expiresAt, data } = parsed;
      if (!isIsoDate(savedAt) || !(expiresAt === null || isIsoDate(expiresAt)) || !("data" in parsed)) {
        discard(key);
        return { status: "corrupt" };
      }
      if (expiresAt !== null && Date.parse(expiresAt) <= now().getTime()) {
        discard(key);
        return { status: "expired" };
      }
      if (validate && !validate(data)) {
        discard(key);
        return { status: "corrupt" };
      }
      return { status: "ok", data: data as T, savedAt };
    },

    remove(key) {
      discard(key);
    },

    clearSurface(surface) {
      return clearSurfaceData(storage, SURFACE_PREFIXES[surface]);
    },
  };
};

/**
 * Returns the browser's local storage when it can be used, or null when it
 * is blocked (private modes, disabled cookies). Callers pass the result to
 * `createDraftStorage`, which then reports "unavailable" instead of throwing.
 */
export const browserStorage = (): StorageLike | null => {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const probe = "aegis.probe";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
};

/** Removes every key that starts with the prefix. Returns how many were removed. */
export const clearSurfaceData = (
  storage: StorageLike | null | undefined,
  prefix: (typeof SURFACE_PREFIXES)[Surface],
): number => {
  if (!storage) return 0;
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key !== null && key.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    return 0;
  }
  return keys.length;
};
