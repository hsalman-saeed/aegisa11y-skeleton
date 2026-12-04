/**
 * The administrative booking as a pure state machine:
 * Browsing -> SlotHeld -> DetailsEntered -> AccessNeedsEntered -> Reviewing
 * -> Booked -> Rescheduled | Cancelled.
 *
 * Holds last SLOT_HOLD_MS from the moment a time is chosen. Every event
 * carries the current time, and expiry is checked before the event is
 * applied, so a stale hold can never be confirmed. Rescheduling is atomic:
 * the old time stays reserved until the new time is confirmed.
 */
import { SLOT_HOLD_MS, isDemoId } from "@aegis/a11y-core";
import { APPOINTMENT_TYPES, CLINICS, PRACTITIONERS, SLOTS, type Slot } from "../fixtures/clinic-fixtures";
import { isValid, validateAccess, validateContact, type AccessNeeds, type Contact } from "./validation";

export type BookingPhase =
  | "Browsing"
  | "SlotHeld"
  | "DetailsEntered"
  | "AccessNeedsEntered"
  | "Reviewing"
  | "Booked"
  | "Rescheduled"
  | "Cancelled";

export interface Hold {
  slotId: string;
  /** Epoch milliseconds when the hold ends. */
  heldUntil: number;
}

export type BookingStatus = "booked" | "rescheduled" | "cancelled";

export interface BookingRecord {
  reference: string;
  clinicId: string;
  appointmentTypeId: string;
  practitionerId: string;
  slotId: string;
  contact: Contact;
  access: AccessNeeds;
  status: BookingStatus;
  /** The slot this booking moved away from, after a reschedule. */
  previousSlotId: string | null;
}

export type BookingNotice = "taken" | "expired" | null;

export interface BookingState {
  phase: BookingPhase;
  clinicId: string;
  appointmentTypeId: string;
  practitionerId: string;
  hold: Hold | null;
  contact: Contact | null;
  access: AccessNeeds | null;
  booking: BookingRecord | null;
  /** A new time held while rescheduling. The booked time stays reserved meanwhile. */
  rescheduleHold: Hold | null;
  notice: BookingNotice;
}

export type BookingEvent =
  | { type: "SELECT_SERVICE"; clinicId: string; appointmentTypeId: string; now: number }
  | { type: "SELECT_PRACTITIONER"; practitionerId: string; now: number }
  | { type: "HOLD_SLOT"; slotId: string; available: boolean; now: number }
  | { type: "TICK"; now: number }
  | { type: "SAVE_CONTACT"; contact: Contact; now: number }
  | { type: "SAVE_ACCESS"; access: AccessNeeds; now: number }
  | { type: "REVIEW"; now: number }
  | { type: "CONFIRM"; reference: string; now: number }
  | { type: "LOAD_BOOKING"; booking: BookingRecord; now: number }
  | { type: "HOLD_NEW_SLOT"; slotId: string; available: boolean; now: number }
  | { type: "CONFIRM_RESCHEDULE"; now: number }
  | { type: "CANCEL_RESCHEDULE"; now: number }
  | { type: "CANCEL"; now: number }
  | { type: "DISMISS_NOTICE" }
  | { type: "RESET" };

export const INITIAL_BOOKING: BookingState = {
  phase: "Browsing",
  clinicId: "",
  appointmentTypeId: "",
  practitionerId: "",
  hold: null,
  contact: null,
  access: null,
  booking: null,
  rescheduleHold: null,
  notice: null,
};

const PRE_BOOKING: readonly BookingPhase[] = ["Browsing", "SlotHeld", "DetailsEntered", "AccessNeedsEntered", "Reviewing"];
const ACTIVE_BOOKING: readonly BookingPhase[] = ["Booked", "Rescheduled"];

export const isPreBooking = (phase: BookingPhase): boolean => PRE_BOOKING.includes(phase);
export const isActiveBooking = (phase: BookingPhase): boolean => ACTIVE_BOOKING.includes(phase);

const slotById = new Map<string, Slot>(SLOTS.map((s) => [s.id, s]));
export const findSlot = (slotId: string): Slot | undefined => slotById.get(slotId);

const holdValid = (hold: Hold | null, now: number): hold is Hold => hold !== null && now < hold.heldUntil;

/** Every slot this state is keeping from other people: the held time, the booked time and a pending new time. */
export const reservedSlots = (state: BookingState): string[] => {
  const ids: string[] = [];
  if (state.hold) ids.push(state.hold.slotId);
  if (state.booking && isActiveBooking(state.phase)) ids.push(state.booking.slotId);
  if (state.rescheduleHold) ids.push(state.rescheduleHold.slotId);
  return ids;
};

const PHASE_ORDER: Record<BookingPhase, number> = {
  Browsing: 0,
  SlotHeld: 1,
  DetailsEntered: 2,
  AccessNeedsEntered: 3,
  Reviewing: 4,
  Booked: 5,
  Rescheduled: 6,
  Cancelled: 7,
};

const atLeast = (phase: BookingPhase, minimum: BookingPhase): BookingPhase =>
  PHASE_ORDER[phase] >= PHASE_ORDER[minimum] ? phase : minimum;

/** Drops holds whose time has run out. Returns the same object when nothing expired. */
export const expireHolds = (state: BookingState, now: number): BookingState => {
  if (state.hold && !holdValid(state.hold, now) && isPreBooking(state.phase)) {
    return { ...state, hold: null, phase: "Browsing", notice: "expired" };
  }
  if (state.rescheduleHold && !holdValid(state.rescheduleHold, now)) {
    return { ...state, rescheduleHold: null, notice: "expired" };
  }
  return state;
};

const slotFitsSelection = (state: BookingState, slotId: string): boolean => {
  const slot = findSlot(slotId);
  return slot !== undefined && slot.practitionerId === state.practitionerId && slot.clinicId === state.clinicId;
};

const releaseHold = (state: BookingState): BookingState =>
  state.hold === null ? state : { ...state, hold: null, phase: "Browsing" };

export const isBookingRecord = (value: unknown): value is BookingRecord => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<BookingRecord>;
  return (
    typeof v.reference === "string" &&
    isDemoId(v.reference) &&
    v.reference.startsWith("DEMO-CLN-") &&
    typeof v.slotId === "string" &&
    findSlot(v.slotId) !== undefined &&
    typeof v.clinicId === "string" &&
    typeof v.appointmentTypeId === "string" &&
    typeof v.practitionerId === "string" &&
    (v.status === "booked" || v.status === "rescheduled" || v.status === "cancelled") &&
    typeof v.contact === "object" &&
    v.contact !== null &&
    typeof v.access === "object" &&
    v.access !== null &&
    (v.previousSlotId === null || typeof v.previousSlotId === "string")
  );
};

const applyEvent = (state: BookingState, event: Exclude<BookingEvent, { type: "RESET" | "DISMISS_NOTICE" | "TICK" }>): BookingState => {
  switch (event.type) {
    case "SELECT_SERVICE": {
      if (!isPreBooking(state.phase)) return state;
      if (!CLINICS.some((c) => c.id === event.clinicId) || !APPOINTMENT_TYPES.some((t) => t.id === event.appointmentTypeId)) {
        return state;
      }
      if (event.clinicId === state.clinicId && event.appointmentTypeId === state.appointmentTypeId) return state;
      if (event.clinicId !== state.clinicId) {
        return { ...releaseHold(state), clinicId: event.clinicId, appointmentTypeId: event.appointmentTypeId, practitionerId: "", notice: null };
      }
      return { ...state, appointmentTypeId: event.appointmentTypeId };
    }
    case "SELECT_PRACTITIONER": {
      if (!isPreBooking(state.phase)) return state;
      const practitioner = PRACTITIONERS.find((p) => p.id === event.practitionerId);
      if (!practitioner || practitioner.clinicId !== state.clinicId || state.appointmentTypeId === "") return state;
      if (practitioner.id === state.practitionerId) return state;
      return { ...releaseHold(state), practitionerId: practitioner.id, notice: null };
    }
    case "HOLD_SLOT": {
      if (!isPreBooking(state.phase) || state.practitionerId === "" || !slotFitsSelection(state, event.slotId)) return state;
      if (state.hold?.slotId === event.slotId) return state;
      if (!event.available) return state.notice === "taken" ? state : { ...state, notice: "taken" };
      return {
        ...state,
        hold: { slotId: event.slotId, heldUntil: event.now + SLOT_HOLD_MS },
        phase: atLeast(state.phase, "SlotHeld"),
        notice: null,
      };
    }
    case "SAVE_CONTACT": {
      if (!isPreBooking(state.phase) || !holdValid(state.hold, event.now) || !isValid(validateContact(event.contact))) return state;
      return { ...state, contact: event.contact, phase: atLeast(state.phase, "DetailsEntered") };
    }
    case "SAVE_ACCESS": {
      if (!isPreBooking(state.phase) || !holdValid(state.hold, event.now) || state.contact === null) return state;
      if (!isValid(validateAccess(event.access))) return state;
      return { ...state, access: event.access, phase: atLeast(state.phase, "AccessNeedsEntered") };
    }
    case "REVIEW": {
      if (!isPreBooking(state.phase) || !holdValid(state.hold, event.now) || state.contact === null || state.access === null) {
        return state;
      }
      return state.phase === "Reviewing" ? state : { ...state, phase: "Reviewing" };
    }
    case "CONFIRM": {
      if (state.phase !== "Reviewing" || !holdValid(state.hold, event.now) || state.contact === null || state.access === null) {
        return state;
      }
      if (!isDemoId(event.reference) || !event.reference.startsWith("DEMO-CLN-")) return state;
      const booking: BookingRecord = {
        reference: event.reference,
        clinicId: state.clinicId,
        appointmentTypeId: state.appointmentTypeId,
        practitionerId: state.practitionerId,
        slotId: state.hold.slotId,
        contact: state.contact,
        access: state.access,
        status: "booked",
        previousSlotId: null,
      };
      return { ...state, phase: "Booked", booking, hold: null, notice: null };
    }
    case "LOAD_BOOKING": {
      if (!isBookingRecord(event.booking)) return state;
      const b = event.booking;
      const phase: BookingPhase = b.status === "cancelled" ? "Cancelled" : b.status === "rescheduled" ? "Rescheduled" : "Booked";
      return {
        ...INITIAL_BOOKING,
        phase,
        clinicId: b.clinicId,
        appointmentTypeId: b.appointmentTypeId,
        practitionerId: b.practitionerId,
        contact: b.contact,
        access: b.access,
        booking: b,
      };
    }
    case "HOLD_NEW_SLOT": {
      if (!isActiveBooking(state.phase) || state.booking === null) return state;
      const slot = findSlot(event.slotId);
      if (!slot || slot.practitionerId !== state.booking.practitionerId || slot.id === state.booking.slotId) return state;
      if (state.rescheduleHold?.slotId === event.slotId) return state;
      if (!event.available) return state.notice === "taken" ? state : { ...state, notice: "taken" };
      return { ...state, rescheduleHold: { slotId: slot.id, heldUntil: event.now + SLOT_HOLD_MS }, notice: null };
    }
    case "CONFIRM_RESCHEDULE": {
      if (!isActiveBooking(state.phase) || state.booking === null || !holdValid(state.rescheduleHold, event.now)) return state;
      const booking: BookingRecord = {
        ...state.booking,
        slotId: state.rescheduleHold.slotId,
        previousSlotId: state.booking.slotId,
        status: "rescheduled",
      };
      return { ...state, phase: "Rescheduled", booking, rescheduleHold: null, notice: null };
    }
    case "CANCEL_RESCHEDULE": {
      return state.rescheduleHold === null ? state : { ...state, rescheduleHold: null };
    }
    case "CANCEL": {
      if (!isActiveBooking(state.phase) || state.booking === null) return state;
      return { ...state, phase: "Cancelled", booking: { ...state.booking, status: "cancelled" }, rescheduleHold: null, notice: null };
    }
  }
};

export const bookingReducer = (state: BookingState, event: BookingEvent): BookingState => {
  if (event.type === "RESET") return INITIAL_BOOKING;
  if (event.type === "DISMISS_NOTICE") return state.notice === null ? state : { ...state, notice: null };
  const fresh = expireHolds(state, event.now);
  if (event.type === "TICK") return fresh;
  return applyEvent(fresh, event);
};

/** True when a stored in-progress booking can be resumed safely. */
export const isResumableState = (value: unknown): value is BookingState => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<BookingState>;
  if (typeof v.phase !== "string" || !isPreBooking(v.phase as BookingPhase)) return false;
  if (typeof v.clinicId !== "string" || typeof v.appointmentTypeId !== "string" || typeof v.practitionerId !== "string") return false;
  if (v.booking !== null || v.rescheduleHold !== null) return false;
  const hold = v.hold;
  if (hold !== null && (typeof hold !== "object" || typeof hold?.slotId !== "string" || typeof hold.heldUntil !== "number")) return false;
  if (v.phase !== "Browsing" && hold === null) return false;
  if (v.phase === "Browsing" && hold !== null) return false;
  return v.notice === null || v.notice === "taken" || v.notice === "expired";
};
