import {
  Button,
  Link,
  Notice,
  SLOT_JUST_TAKEN,
  SelectField,
  holdExpiredNotice,
  slotHeldNotice,
  useAnnounce,
  useRouter,
} from "@aegis/a11y-core";
import { useEffect, useRef } from "react";
import { BookingSummary } from "../components/BookingSummary";
import { SlotGrid } from "../components/SlotGrid";
import { formatClock, formatSlotStart } from "../components/format";
import { PRACTITIONERS } from "../fixtures/clinic-fixtures";
import { ClinicLayout } from "../layout/ClinicLayout";
import { findSlot } from "../state/booking-machine";
import { useClinic } from "../state/ClinicStore";
import { FIELD_IDS } from "../state/validation";

export function TimePage() {
  const { booking, send, holdSlot, isFree } = useClinic();
  const { navigate } = useRouter();
  const announce = useAnnounce();
  const heading = "Choose who you see and when";
  const practitioners = PRACTITIONERS.filter((p) => p.clinicId === booking.clinicId);
  const practitioner = practitioners.find((p) => p.id === booking.practitionerId);
  const heldSlot = booking.hold ? findSlot(booking.hold.slotId) : undefined;

  // Announce hold, clash and expiry changes without moving focus.
  const lastNotice = useRef<string | null>(null);
  useEffect(() => {
    const message =
      booking.notice === "taken"
        ? SLOT_JUST_TAKEN
        : booking.notice === "expired"
          ? holdExpiredNotice()
          : heldSlot && booking.hold
            ? `${formatSlotStart(heldSlot.start)} chosen. ${slotHeldNotice()}`
            : null;
    if (message && message !== lastNotice.current) announce(message, booking.notice === "expired" ? "assertive" : "polite");
    lastNotice.current = message;
  }, [booking.notice, booking.hold, heldSlot, announce]);

  if (booking.clinicId === "" || booking.appointmentTypeId === "") {
    return (
      <ClinicLayout title="Choose a clinic first" pageKey="time">
        <h1>Choose a clinic first</h1>
        <p>
          <Link to="/book">Choose a clinic and appointment type</Link> before picking a time.
        </p>
      </ClinicLayout>
    );
  }

  return (
    <ClinicLayout title={heading} pageKey="time" summary={<BookingSummary booking={booking} />}>
      <p className="clinic-step">Step 2 of 5</p>
      <h1>{heading}</h1>
      <SelectField
        label="Who would you like to see?"
        name="practitioner"
        id={FIELD_IDS.practitionerId}
        options={practitioners.map((p) => ({ value: p.id, label: `${p.name}, ${p.roleTitle} (speaks ${p.languages.join(", ")})` }))}
        value={booking.practitionerId}
        onChange={(practitionerId) => send({ type: "SELECT_PRACTITIONER", practitionerId })}
      />

      {booking.notice === "taken" ? (
        <Notice tone="warning" label="Time not available">
          {SLOT_JUST_TAKEN}
        </Notice>
      ) : null}
      {booking.notice === "expired" ? (
        <Notice tone="warning" label="Hold ended">
          {holdExpiredNotice()}
        </Notice>
      ) : null}
      {heldSlot && booking.hold ? (
        <Notice tone="success" label="Time held">
          {`${formatSlotStart(heldSlot.start)}. ${slotHeldNotice()} Held until ${formatClock(booking.hold.heldUntil)}.`}
        </Notice>
      ) : null}

      {practitioner ? (
        <>
          <h2>Available times</h2>
          <p className="clinic-grid__help">
            Use the arrow keys to move between times, then press Enter or Space to choose one.
          </p>
          <SlotGrid
            practitionerId={practitioner.id}
            practitionerName={practitioner.name}
            selectedSlotId={booking.hold?.slotId ?? null}
            selectedLabel="Held for you"
            isFree={(slotId) => isFree(slotId)}
            onChoose={holdSlot}
          />
        </>
      ) : (
        <p>Choose a person to see their available times.</p>
      )}

      <div className="aegis-button-row">
        <Button disabled={booking.hold === null} disabledReason="Choose a time first." onClick={() => navigate("/book/details")}>
          Continue
        </Button>
        <Button variant="secondary" onClick={() => navigate("/book")}>
          Back
        </Button>
      </div>
    </ClinicLayout>
  );
}
