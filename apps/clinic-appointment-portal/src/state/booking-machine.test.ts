import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SLOT_HOLD_MS } from "@aegis/a11y-core";
import { APPOINTMENT_TYPES, CLINICS, INTERPRETER_LANGUAGES, PRACTITIONERS, SLOTS } from "../fixtures/clinic-fixtures";
import {
  INITIAL_BOOKING,
  bookingReducer,
  isActiveBooking,
  isPreBooking,
  reservedSlots,
  type BookingEvent,
  type BookingState,
} from "./booking-machine";

const T0 = Date.UTC(2027, 0, 4, 9, 0, 0);
const CONTACT = { fullName: "Sam Rivera", email: "sam@example.com", phone: "" };
const ACCESS = { needs: ["interpreter"], language: "Polish", note: "" };

const riversideSlots = SLOTS.filter((s) => s.practitionerId === "p-amara");

/** Events with a relative time step; time only moves forward. */
type Step = { event: (now: number) => BookingEvent; advance: number };

const step = (event: (now: number) => BookingEvent): fc.Arbitrary<Step> =>
  fc.integer({ min: 0, max: SLOT_HOLD_MS / 2 }).map((advance) => ({ event, advance }));

const eventArb: fc.Arbitrary<Step> = fc.oneof(
  fc.tuple(fc.constantFrom(...CLINICS.map((c) => c.id)), fc.constantFrom(...APPOINTMENT_TYPES.map((t) => t.id))).chain(([clinicId, typeId]) =>
    step((now) => ({ type: "SELECT_SERVICE", clinicId, appointmentTypeId: typeId, now })),
  ),
  fc.constantFrom(...PRACTITIONERS.map((p) => p.id)).chain((practitionerId) => step((now) => ({ type: "SELECT_PRACTITIONER", practitionerId, now }))),
  fc.tuple(fc.constantFrom(...SLOTS.map((s) => s.id)), fc.boolean()).chain(([slotId, available]) =>
    step((now) => ({ type: "HOLD_SLOT", slotId, available, now })),
  ),
  step((now) => ({ type: "TICK", now })),
  fc.constantFrom(CONTACT, { fullName: "", email: "bad", phone: "x" }).chain((contact) => step((now) => ({ type: "SAVE_CONTACT", contact, now }))),
  fc
    .constantFrom(ACCESS, { needs: [], language: "", note: "" }, { needs: ["interpreter"], language: "", note: "" })
    .chain((access) => step((now) => ({ type: "SAVE_ACCESS", access, now }))),
  step((now) => ({ type: "REVIEW", now })),
  fc.constantFrom("DEMO-CLN-7K2M", "DEMO-CIV-7K2M", "nope").chain((reference) => step((now) => ({ type: "CONFIRM", reference, now }))),
  fc.tuple(fc.constantFrom(...SLOTS.map((s) => s.id)), fc.boolean()).chain(([slotId, available]) =>
    step((now) => ({ type: "HOLD_NEW_SLOT", slotId, available, now })),
  ),
  step((now) => ({ type: "CONFIRM_RESCHEDULE", now })),
  step((now) => ({ type: "CANCEL_RESCHEDULE", now })),
  step((now) => ({ type: "CANCEL", now })),
  fc.constant({ event: () => ({ type: "DISMISS_NOTICE" }) as BookingEvent, advance: 0 }),
);

/** A path that reaches Booked quickly, so later random events explore manage flows. */
const bookedPrefix = (start: number): { events: BookingEvent[]; end: number } => {
  const slot = riversideSlots.find((s) => s.available);
  if (!slot) throw new Error("fixture has no free slot");
  const now = start;
  return {
    events: [
      { type: "SELECT_SERVICE", clinicId: "riverside", appointmentTypeId: "standard", now },
      { type: "SELECT_PRACTITIONER", practitionerId: "p-amara", now },
      { type: "HOLD_SLOT", slotId: slot.id, available: true, now },
      { type: "SAVE_CONTACT", contact: CONTACT, now },
      { type: "SAVE_ACCESS", access: ACCESS, now },
      { type: "REVIEW", now },
      { type: "CONFIRM", reference: "DEMO-CLN-7K2M", now },
    ],
    end: now,
  };
};

const simulate = (steps: readonly Step[], withBookedPrefix: boolean) => {
  let now = T0;
  const events: BookingEvent[] = [];
  if (withBookedPrefix) events.push(...bookedPrefix(now).events);
  for (const s of steps) {
    now += s.advance;
    events.push(s.event(now));
  }
  const states: BookingState[] = [INITIAL_BOOKING];
  let state = INITIAL_BOOKING;
  for (const e of events) {
    state = bookingReducer(state, e);
    states.push(state);
  }
  return { events, states };
};

const RUNS = { numRuns: 250 };
const scenario = fc.tuple(fc.array(eventArb, { maxLength: 30 }), fc.boolean());

describe("clinic booking machine", () => {
  it("walks the happy path through every phase", () => {
    const { states } = simulate([], true);
    const phases = states.map((s) => s.phase);
    expect(phases).toEqual(["Browsing", "Browsing", "Browsing", "SlotHeld", "DetailsEntered", "AccessNeedsEntered", "Reviewing", "Booked"]);
    const booked = states.at(-1) as BookingState;
    expect(booked.booking?.reference).toBe("DEMO-CLN-7K2M");
    expect(booked.hold).toBeNull();
  });

  it("holds a time for exactly the configured minutes and then expires it", () => {
    let s = simulate([], false).states.at(-1) as BookingState;
    s = bookingReducer(s, { type: "SELECT_SERVICE", clinicId: "riverside", appointmentTypeId: "standard", now: T0 });
    s = bookingReducer(s, { type: "SELECT_PRACTITIONER", practitionerId: "p-amara", now: T0 });
    const free = riversideSlots.find((x) => x.available);
    s = bookingReducer(s, { type: "HOLD_SLOT", slotId: free?.id ?? "", available: true, now: T0 });
    expect(s.hold?.heldUntil).toBe(T0 + SLOT_HOLD_MS);
    expect(bookingReducer(s, { type: "TICK", now: T0 + SLOT_HOLD_MS - 1 }).hold).not.toBeNull();
    const expired = bookingReducer(s, { type: "TICK", now: T0 + SLOT_HOLD_MS });
    expect(expired.hold).toBeNull();
    expect(expired.phase).toBe("Browsing");
    expect(expired.notice).toBe("expired");
  });

  it("marks a taken time without holding it", () => {
    let s = INITIAL_BOOKING;
    s = bookingReducer(s, { type: "SELECT_SERVICE", clinicId: "riverside", appointmentTypeId: "standard", now: T0 });
    s = bookingReducer(s, { type: "SELECT_PRACTITIONER", practitionerId: "p-amara", now: T0 });
    s = bookingReducer(s, { type: "HOLD_SLOT", slotId: riversideSlots[0]?.id ?? "", available: false, now: T0 });
    expect(s.hold).toBeNull();
    expect(s.notice).toBe("taken");
  });

  it("phase invariants hold in every reachable state", () => {
    fc.assert(
      fc.property(scenario, ([steps, prefix]) => {
        for (const s of simulate(steps, prefix).states) {
          const preHold = ["SlotHeld", "DetailsEntered", "AccessNeedsEntered", "Reviewing"].includes(s.phase);
          expect(s.hold !== null).toBe(preHold);
          if (["DetailsEntered", "AccessNeedsEntered", "Reviewing"].includes(s.phase)) expect(s.contact).not.toBeNull();
          if (["AccessNeedsEntered", "Reviewing"].includes(s.phase)) expect(s.access).not.toBeNull();
          expect(s.booking !== null).toBe(!isPreBooking(s.phase));
          if (!isActiveBooking(s.phase)) expect(s.rescheduleHold).toBeNull();
          if (s.phase === "Cancelled") expect(reservedSlots(s)).toEqual([]);
          const reserved = reservedSlots(s);
          expect(new Set(reserved).size).toBe(reserved.length);
        }
      }),
      RUNS,
    );
  });

  it("no hold ever outlives its time limit", () => {
    fc.assert(
      fc.property(scenario, ([steps, prefix]) => {
        const { events, states } = simulate(steps, prefix);
        events.forEach((e, i) => {
          const after = states[i + 1] as BookingState;
          if ("now" in e) {
            if (after.hold) expect(after.hold.heldUntil).toBeGreaterThan(e.now);
            if (after.rescheduleHold) expect(after.rescheduleHold.heldUntil).toBeGreaterThan(e.now);
            if (after.hold) expect(after.hold.heldUntil - e.now).toBeLessThanOrEqual(SLOT_HOLD_MS);
          }
        });
      }),
      RUNS,
    );
  });

  it("rescheduling is atomic: the booked time stays reserved until the new time is confirmed", () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 30 }), (steps) => {
        const { events, states } = simulate(steps, true);
        events.forEach((e, i) => {
          const before = states[i] as BookingState;
          const after = states[i + 1] as BookingState;
          if (!isActiveBooking(before.phase) || before.booking === null) return;
          if (after.phase === "Cancelled") {
            expect(e.type).toBe("CANCEL");
            return;
          }
          expect(isActiveBooking(after.phase)).toBe(true);
          expect(reservedSlots(after)).toContain(after.booking?.slotId);
          if (after.booking?.slotId !== before.booking.slotId) {
            expect(e.type).toBe("CONFIRM_RESCHEDULE");
            expect(after.booking?.slotId).toBe(before.rescheduleHold?.slotId);
            expect(after.booking?.previousSlotId).toBe(before.booking.slotId);
            expect(after.phase).toBe("Rescheduled");
          }
        });
      }),
      RUNS,
    );
  });

  it("only CONFIRM from Reviewing with a live hold creates a booking", () => {
    fc.assert(
      fc.property(scenario, ([steps, prefix]) => {
        const { events, states } = simulate(steps, prefix);
        events.forEach((e, i) => {
          const before = states[i] as BookingState;
          const after = states[i + 1] as BookingState;
          if (before.booking === null && after.booking !== null) {
            expect(e.type).toBe("CONFIRM");
            expect(before.phase).toBe("Reviewing");
            expect(after.booking.reference.startsWith("DEMO-CLN-")).toBe(true);
            expect(after.booking.slotId).toBe(before.hold?.slotId);
          }
        });
      }),
      RUNS,
    );
  });

  it("a confirmed time cannot use an expired hold", () => {
    const { states } = simulate([], false);
    let s = states.at(-1) as BookingState;
    const free = riversideSlots.find((x) => x.available)?.id ?? "";
    s = bookingReducer(s, { type: "SELECT_SERVICE", clinicId: "riverside", appointmentTypeId: "standard", now: T0 });
    s = bookingReducer(s, { type: "SELECT_PRACTITIONER", practitionerId: "p-amara", now: T0 });
    s = bookingReducer(s, { type: "HOLD_SLOT", slotId: free, available: true, now: T0 });
    s = bookingReducer(s, { type: "SAVE_CONTACT", contact: CONTACT, now: T0 });
    s = bookingReducer(s, { type: "SAVE_ACCESS", access: { needs: [], language: "", note: "" }, now: T0 });
    s = bookingReducer(s, { type: "REVIEW", now: T0 });
    const late = bookingReducer(s, { type: "CONFIRM", reference: "DEMO-CLN-7K2M", now: T0 + SLOT_HOLD_MS + 1 });
    expect(late.booking).toBeNull();
    expect(late.notice).toBe("expired");
    expect(late.contact).toEqual(CONTACT);
  });

  it("requires a language when an interpreter is chosen", () => {
    expect(INTERPRETER_LANGUAGES).toContain("Polish");
    const { states } = simulate([], false);
    let s = states.at(-1) as BookingState;
    const free = riversideSlots.find((x) => x.available)?.id ?? "";
    s = bookingReducer(s, { type: "SELECT_SERVICE", clinicId: "riverside", appointmentTypeId: "standard", now: T0 });
    s = bookingReducer(s, { type: "SELECT_PRACTITIONER", practitionerId: "p-amara", now: T0 });
    s = bookingReducer(s, { type: "HOLD_SLOT", slotId: free, available: true, now: T0 });
    s = bookingReducer(s, { type: "SAVE_CONTACT", contact: CONTACT, now: T0 });
    const without = bookingReducer(s, { type: "SAVE_ACCESS", access: { needs: ["interpreter"], language: "", note: "" }, now: T0 });
    expect(without).toBe(s);
  });
});
