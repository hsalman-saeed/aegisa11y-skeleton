import {
  Button,
  ConfirmDialog,
  ErrorSummary,
  ID_PATTERN,
  Notice,
  SLOT_JUST_TAKEN,
  SummaryList,
  TextField,
  holdExpiredNotice,
  slotHeldNotice,
  useAnnounce,
  type ErrorSummaryItem,
} from "@aegis/a11y-core";
import { useEffect, useReducer, useRef, useState, type FormEvent } from "react";
import { SlotGrid } from "../components/SlotGrid";
import { bookingRows } from "../components/booking-rows";
import { formatClock, formatSlotStart } from "../components/format";
import { PRACTITIONERS } from "../fixtures/clinic-fixtures";
import { ClinicLayout } from "../layout/ClinicLayout";
import { INITIAL_BOOKING, bookingReducer, findSlot, isActiveBooking } from "../state/booking-machine";
import { useClinic } from "../state/ClinicStore";
import { FIELD_IDS } from "../state/validation";

export function ManagePage() {
  const { findBooking, saveBooking, claimCheck, isFree, now } = useClinic();
  const announce = useAnnounce();
  const [state, dispatch] = useReducer(bookingReducer, INITIAL_BOOKING);
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [rescheduling, setRescheduling] = useState(false);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const record = state.booking;

  // Expire a pending new time on a timer as well as on every event.
  const hasPending = state.rescheduleHold !== null;
  useEffect(() => {
    if (!hasPending) return undefined;
    const id = window.setInterval(() => dispatch({ type: "TICK", now: now() }), 15_000);
    return () => window.clearInterval(id);
  }, [hasPending, now]);

  // Move focus to the outcome after a reschedule or cancellation.
  const phase = state.phase;
  const firstPhase = useRef(phase);
  useEffect(() => {
    if (phase === firstPhase.current) return;
    firstPhase.current = phase;
    if (phase === "Rescheduled" || phase === "Cancelled") {
      const id = window.setTimeout(() => statusHeading.current?.focus(), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [phase]);

  useEffect(() => {
    if (state.notice === "taken") announce(SLOT_JUST_TAKEN);
    if (state.notice === "expired") announce(holdExpiredNotice(), "assertive");
  }, [state.notice, announce]);

  const onFind = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const value = reference.trim().toUpperCase();
    let message: string | null = null;
    if (value.length === 0) message = "Enter your booking reference";
    else if (!ID_PATTERN.test(value) || !value.startsWith("DEMO-CLN-")) {
      message = "Enter a booking reference in the format DEMO-CLN- and 4 letters or numbers";
    }
    const found = message === null ? findBooking(value) : undefined;
    if (message === null && !found) message = "No booking found with that reference. Check it and try again.";
    if (message !== null || !found) {
      setErrors([{ fieldId: FIELD_IDS.reference, message: message ?? "" }]);
      setAttempt((n) => n + 1);
      return;
    }
    setErrors([]);
    dispatch({ type: "LOAD_BOOKING", booking: found, now: now() });
    setRescheduling(false);
    announce(`Booking ${found.reference} found.`);
  };

  const heading = "Manage a booking";
  const title = `${errors.length > 0 ? "Error: " : ""}${heading}`;
  const practitioner = record ? PRACTITIONERS.find((p) => p.id === record.practitionerId) : undefined;
  const pendingSlot = state.rescheduleHold ? findSlot(state.rescheduleHold.slotId) : undefined;

  return (
    <ClinicLayout title={title} pageKey="manage">
      <ErrorSummary errors={errors} focusKey={attempt} />
      <h1>{heading}</h1>
      {record === null ? (
        <form noValidate onSubmit={onFind} className="clinic-find">
          <TextField
            label="Booking reference"
            name="reference"
            id={FIELD_IDS.reference}
            hint="It starts with DEMO-CLN-, for example DEMO-CLN-7K2M."
            autoComplete="off"
            spellCheck={false}
            value={reference}
            error={errors[0]?.message}
            onChange={setReference}
          />
          <div className="aegis-button-row">
            <Button type="submit">Find booking</Button>
          </div>
        </form>
      ) : null}

      {record !== null && state.phase === "Cancelled" ? (
        <>
          <h2 ref={statusHeading} tabIndex={-1}>
            Booking cancelled
          </h2>
          <Notice tone="success" label="Cancelled">
            {`Booking ${record.reference} is cancelled and the time is free for someone else.`}
          </Notice>
        </>
      ) : null}

      {record !== null && state.phase === "Rescheduled" && !rescheduling ? (
        <>
          <h2 ref={statusHeading} tabIndex={-1}>
            Booking moved
          </h2>
          <Notice tone="success" label="Moved">
            {`Your appointment is now on ${formatSlotStart(findSlot(record.slotId)?.start ?? "")}. The old time has been released.`}
          </Notice>
        </>
      ) : null}

      {record !== null && isActiveBooking(state.phase) ? (
        <>
          <h2>Booking {record.reference}</h2>
          <SummaryList rows={bookingRows({ ...record }, false)} />

          {rescheduling && practitioner ? (
            <section aria-labelledby="reschedule-title" className="clinic-reschedule">
              <h3 id="reschedule-title">Choose a new time with {practitioner.name}</h3>
              <p>Your current time stays booked until you confirm the new one.</p>
              {state.notice === "taken" ? (
                <Notice tone="warning" label="Time not available">
                  {SLOT_JUST_TAKEN}
                </Notice>
              ) : null}
              {state.notice === "expired" ? (
                <Notice tone="warning" label="Hold ended">
                  {holdExpiredNotice()}
                </Notice>
              ) : null}
              {pendingSlot && state.rescheduleHold ? (
                <Notice tone="success" label="New time held">
                  {`${formatSlotStart(pendingSlot.start)}. ${slotHeldNotice()} Held until ${formatClock(state.rescheduleHold.heldUntil)}.`}
                </Notice>
              ) : null}
              <SlotGrid
                practitionerId={practitioner.id}
                practitionerName={practitioner.name}
                selectedSlotId={state.rescheduleHold?.slotId ?? null}
                selectedLabel="Held for you"
                currentSlotId={record.slotId}
                isFree={(slotId) => isFree(slotId, record.reference)}
                onChoose={(slotId) =>
                  dispatch({ type: "HOLD_NEW_SLOT", slotId, available: claimCheck(slotId, record.reference), now: now() })
                }
              />
              <div className="aegis-button-row">
                <Button
                  disabled={state.rescheduleHold === null}
                  disabledReason="Choose a new time first."
                  onClick={() => {
                    const next = bookingReducer(state, { type: "CONFIRM_RESCHEDULE", now: now() });
                    dispatch({ type: "CONFIRM_RESCHEDULE", now: now() });
                    if (next.phase === "Rescheduled" && next.booking) {
                      saveBooking(next.booking);
                      setRescheduling(false);
                    }
                  }}
                >
                  Confirm new time
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    dispatch({ type: "CANCEL_RESCHEDULE", now: now() });
                    setRescheduling(false);
                  }}
                >
                  Keep my current time
                </Button>
              </div>
            </section>
          ) : (
            <div className="aegis-button-row">
              <Button variant="secondary" onClick={() => setRescheduling(true)}>
                Change the time
              </Button>
              <ConfirmDialog
                triggerLabel="Cancel this booking"
                title="Cancel this booking?"
                description={`Your appointment on ${formatSlotStart(findSlot(record.slotId)?.start ?? "")} will be cancelled and the time released.`}
                confirmLabel="Yes, cancel the booking"
                cancelLabel="No, keep it"
                onConfirm={() => {
                  const next = bookingReducer(state, { type: "CANCEL", now: now() });
                  dispatch({ type: "CANCEL", now: now() });
                  if (next.booking) saveBooking(next.booking);
                }}
              />
            </div>
          )}
        </>
      ) : null}
    </ClinicLayout>
  );
}
