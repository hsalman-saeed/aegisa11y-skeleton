import { slotHeldNotice } from "@aegis/a11y-core";
import { APPOINTMENT_TYPES, CLINICS, PRACTITIONERS } from "../fixtures/clinic-fixtures";
import { findSlot, type BookingState } from "../state/booking-machine";
import { formatClock, formatSlotStart } from "./format";

/** The right-hand panel listing what has been chosen so far. */
export function BookingSummary({ booking }: { booking: BookingState }) {
  const clinic = CLINICS.find((c) => c.id === booking.clinicId);
  const type = APPOINTMENT_TYPES.find((t) => t.id === booking.appointmentTypeId);
  const practitioner = PRACTITIONERS.find((p) => p.id === booking.practitionerId);
  const slot = booking.hold ? findSlot(booking.hold.slotId) : undefined;

  return (
    <section className="clinic-summary" aria-labelledby="booking-summary-title">
      <h2 id="booking-summary-title">Your booking so far</h2>
      <dl className="clinic-summary__list">
        <div>
          <dt>Clinic</dt>
          <dd>{clinic?.name ?? "Not chosen yet"}</dd>
        </div>
        <div>
          <dt>Appointment</dt>
          <dd>{type ? `${type.label} (${type.durationMinutes} minutes)` : "Not chosen yet"}</dd>
        </div>
        <div>
          <dt>With</dt>
          <dd>{practitioner ? `${practitioner.name}, ${practitioner.roleTitle}` : "Not chosen yet"}</dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{slot ? formatSlotStart(slot.start) : "Not chosen yet"}</dd>
        </div>
      </dl>
      {booking.hold ? (
        <p className="clinic-summary__hold">
          {slotHeldNotice()} Held until {formatClock(booking.hold.heldUntil)}.
        </p>
      ) : null}
    </section>
  );
}
