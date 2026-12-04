/**
 * Deterministic slot availability for the demo. A slot is free when the
 * fixture marks it available and no stored booking or revealed clash
 * uses it. To show the "just taken" path without any server, every
 * free 10:30 slot behaves as if someone else booked it a moment before:
 * the first attempt to hold it fails and it is then shown as taken.
 */
import { SLOTS, type Slot } from "../fixtures/clinic-fixtures";
import type { BookingRecord } from "./booking-machine";

export const isRaceSlot = (slot: Slot): boolean => slot.available && slot.start.endsWith("T10:30");

export interface AvailabilityInput {
  bookings: readonly BookingRecord[];
  /** Slots already revealed as taken by someone else. */
  revealedTaken: ReadonlySet<string>;
  /** A booking whose own slot should not count as taken (when rescheduling it). */
  ignoreReference?: string | undefined;
}

export const takenSlotIds = ({ bookings, revealedTaken, ignoreReference }: AvailabilityInput): Set<string> => {
  const taken = new Set<string>(revealedTaken);
  for (const b of bookings) {
    if (b.status !== "cancelled" && b.reference !== ignoreReference) taken.add(b.slotId);
  }
  for (const s of SLOTS) if (!s.available) taken.add(s.id);
  return taken;
};

export const slotsFor = (practitionerId: string): Slot[] => SLOTS.filter((s) => s.practitionerId === practitionerId);
