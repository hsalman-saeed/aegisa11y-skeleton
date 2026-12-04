import { STORAGE_KEYS, createIdGenerator, type DraftStorage, type IdGenerator } from "@aegis/a11y-core";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { isRaceSlot, takenSlotIds } from "./availability";
import {
  INITIAL_BOOKING,
  bookingReducer,
  findSlot,
  isBookingRecord,
  isResumableState,
  type BookingEvent,
  type BookingRecord,
  type BookingState,
} from "./booking-machine";
import { SEEDED_BOOKINGS } from "./seeded-bookings";

/**
 * Holds the booking in progress, the bookings made on this device and the
 * preferences, all through the shared draft storage helper. Nothing is
 * ever sent anywhere.
 */

export interface ClinicPrefs {
  developerView: boolean;
  reducedMotion: boolean;
}

/** Events without a time; the store adds the current time. */
export type TimedEvent = BookingEvent extends infer E ? (E extends { now: number } ? Omit<E, "now"> : E) : never;

export interface ClinicStore {
  booking: BookingState;
  send: (event: TimedEvent) => void;
  now: () => number;
  /** Bookings on this device plus the seeded demo booking. */
  bookings: readonly BookingRecord[];
  storageAvailable: boolean;
  /** Is this slot free for someone booking it now? */
  isFree: (slotId: string, ignoreReference?: string) => boolean;
  /** Tries to hold a slot for the booking in progress. */
  holdSlot: (slotId: string) => void;
  /** Confirms the booking under review. Returns the reference and whether it was saved. */
  confirm: () => { reference: string; saved: boolean } | null;
  lastConfirmation: { reference: string; saved: boolean } | null;
  /** Saves a changed booking (after reschedule or cancel). */
  saveBooking: (record: BookingRecord) => boolean;
  findBooking: (reference: string) => BookingRecord | undefined;
  /** Marks a race slot as taken when someone tries it; returns whether it was free. */
  claimCheck: (slotId: string, ignoreReference?: string) => boolean;
  prefs: ClinicPrefs;
  setPrefs: (prefs: Partial<ClinicPrefs>) => void;
  clearData: () => void;
}

const StoreContext = createContext<ClinicStore | null>(null);

const DEFAULT_PREFS: ClinicPrefs = { developerView: false, reducedMotion: false };

const isBookingList = (value: unknown): value is BookingRecord[] => Array.isArray(value) && value.every(isBookingRecord);
const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((v) => typeof v === "string");
const isPrefs = (value: unknown): value is ClinicPrefs =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as ClinicPrefs).developerView === "boolean" &&
  typeof (value as ClinicPrefs).reducedMotion === "boolean";

export interface ClinicStoreProviderProps {
  storage: DraftStorage;
  children: ReactNode;
  now?: (() => number) | undefined;
  idSeed?: number | undefined;
  /** How often to check for an expired hold, in milliseconds. */
  tickMs?: number | undefined;
}

const TICK_MS = 15_000;

export function ClinicStoreProvider({ storage, children, now = Date.now, idSeed, tickMs = TICK_MS }: ClinicStoreProviderProps) {
  const boot = useRef<{ booking: BookingState; available: boolean } | null>(null);
  if (boot.current === null) {
    const draft = storage.read<BookingState>(STORAGE_KEYS.clinicDraft, isResumableState);
    const resumed = draft.status === "ok" ? bookingReducer(draft.data, { type: "TICK", now: now() }) : INITIAL_BOOKING;
    boot.current = { booking: resumed, available: draft.status !== "unavailable" };
  }

  const [booking, dispatch] = useReducer(bookingReducer, boot.current.booking);
  const [storageAvailable] = useState(boot.current.available);
  const [localBookings, setLocalBookings] = useState<readonly BookingRecord[]>(() => {
    const r = storage.read<BookingRecord[]>(STORAGE_KEYS.clinicBookings, isBookingList);
    return r.status === "ok" ? r.data : [];
  });
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => {
    const r = storage.read<string[]>(STORAGE_KEYS.clinicSlotOverlay, isStringList);
    return new Set(r.status === "ok" ? r.data : []);
  });
  const [prefs, setPrefsState] = useState<ClinicPrefs>(() => {
    const r = storage.read<ClinicPrefs>(STORAGE_KEYS.clinicPrefs, isPrefs);
    return r.status === "ok" ? r.data : DEFAULT_PREFS;
  });
  const [lastConfirmation, setLastConfirmation] = useState<ClinicStore["lastConfirmation"]>(null);
  const generator = useRef<IdGenerator>(createIdGenerator("clinic", idSeed === undefined ? {} : { seed: idSeed }));

  const send = useCallback((event: TimedEvent) => dispatch({ ...event, now: now() } as BookingEvent), [now]);

  // Persist the booking in progress; drop the draft once booked.
  useEffect(() => {
    if (booking === INITIAL_BOOKING) return;
    if (booking.booking !== null) storage.remove(STORAGE_KEYS.clinicDraft);
    else storage.write(STORAGE_KEYS.clinicDraft, booking);
  }, [booking, storage]);

  // Check the hold on a timer as well as on every event.
  const hasHold = booking.hold !== null;
  useEffect(() => {
    if (!hasHold) return undefined;
    const id = window.setInterval(() => dispatch({ type: "TICK", now: now() }), tickMs);
    return () => window.clearInterval(id);
  }, [hasHold, now, tickMs]);

  const bookings = useMemo(() => {
    const local = new Set(localBookings.map((b) => b.reference));
    return [...localBookings, ...SEEDED_BOOKINGS.filter((b) => !local.has(b.reference))];
  }, [localBookings]);

  const isFree = useCallback(
    (slotId: string, ignoreReference?: string) =>
      findSlot(slotId) !== undefined && !takenSlotIds({ bookings, revealedTaken: revealed, ignoreReference }).has(slotId),
    [bookings, revealed],
  );

  const claimCheck = useCallback(
    (slotId: string, ignoreReference?: string): boolean => {
      if (!isFree(slotId, ignoreReference)) return false;
      const slot = findSlot(slotId);
      if (slot && isRaceSlot(slot)) {
        const next = new Set(revealed).add(slotId);
        setRevealed(next);
        storage.write(STORAGE_KEYS.clinicSlotOverlay, [...next].sort());
        return false;
      }
      return true;
    },
    [isFree, revealed, storage],
  );

  const holdSlot = useCallback(
    (slotId: string) => send({ type: "HOLD_SLOT", slotId, available: claimCheck(slotId) }),
    [send, claimCheck],
  );

  const persistBookings = useCallback(
    (list: readonly BookingRecord[]): boolean => {
      setLocalBookings(list);
      return storage.write(STORAGE_KEYS.clinicBookings, list) === "ok";
    },
    [storage],
  );

  const confirm = useCallback<ClinicStore["confirm"]>(() => {
    const taken = new Set(bookings.map((b) => b.reference));
    const reference = generator.current.next(taken);
    const next = bookingReducer(booking, { type: "CONFIRM", reference, now: now() });
    dispatch({ type: "CONFIRM", reference, now: now() });
    if (next.booking === null) return null;
    const saved = persistBookings([next.booking, ...localBookings]);
    storage.remove(STORAGE_KEYS.clinicDraft);
    const outcome = { reference, saved };
    setLastConfirmation(outcome);
    return outcome;
  }, [booking, bookings, localBookings, now, persistBookings, storage]);

  const saveBooking = useCallback(
    (record: BookingRecord): boolean => {
      const others = localBookings.filter((b) => b.reference !== record.reference);
      return persistBookings([record, ...others]);
    },
    [localBookings, persistBookings],
  );

  const findBooking = useCallback(
    (reference: string) => bookings.find((b) => b.reference === reference.trim().toUpperCase()),
    [bookings],
  );

  const setPrefs = useCallback(
    (partial: Partial<ClinicPrefs>) => {
      setPrefsState((current) => {
        const next = { ...current, ...partial };
        storage.write(STORAGE_KEYS.clinicPrefs, next);
        return next;
      });
    },
    [storage],
  );

  const clearData = useCallback(() => {
    storage.clearSurface("clinic");
    setLocalBookings([]);
    setRevealed(new Set());
    setPrefsState(DEFAULT_PREFS);
    setLastConfirmation(null);
    dispatch({ type: "RESET" });
  }, [storage]);

  const value = useMemo<ClinicStore>(
    () => ({
      booking,
      send,
      now,
      bookings,
      storageAvailable,
      isFree,
      holdSlot,
      confirm,
      lastConfirmation,
      saveBooking,
      findBooking,
      claimCheck,
      prefs,
      setPrefs,
      clearData,
    }),
    [booking, send, now, bookings, storageAvailable, isFree, holdSlot, confirm, lastConfirmation, saveBooking, findBooking, claimCheck, prefs, setPrefs, clearData],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useClinic = (): ClinicStore => {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useClinic must be used inside <ClinicStoreProvider>.");
  return value;
};
