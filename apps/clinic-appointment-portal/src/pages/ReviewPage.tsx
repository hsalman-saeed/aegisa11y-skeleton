import { Button, Link, SummaryList, slotHeldNotice, useRouter } from "@aegis/a11y-core";
import { useEffect } from "react";
import { BookingSummary } from "../components/BookingSummary";
import { HoldGuard } from "../components/HoldGuard";
import { bookingRows } from "../components/booking-rows";
import { ClinicLayout } from "../layout/ClinicLayout";
import { useClinic } from "../state/ClinicStore";

export function ReviewPage() {
  const { booking, send, confirm } = useClinic();
  const { navigate } = useRouter();
  const ready = booking.hold !== null && booking.contact !== null && booking.access !== null;

  useEffect(() => {
    if (ready && booking.phase !== "Reviewing") send({ type: "REVIEW" });
  }, [ready, booking.phase, send]);

  if (booking.booking !== null) {
    return (
      <ClinicLayout title="This booking is confirmed" pageKey="review">
        <h1>This booking is confirmed</h1>
        <p>
          <Link to="/book/card">View your visit card</Link>
        </p>
      </ClinicLayout>
    );
  }
  if (booking.hold === null) return <HoldGuard pageKey="review" expired={booking.notice === "expired"} />;
  if (!ready) {
    return (
      <ClinicLayout title="Some details are missing" pageKey="review">
        <h1>Some details are missing</h1>
        <p>
          <Link to="/book/details">Add your contact details</Link> and then choose any support you need.
        </p>
      </ClinicLayout>
    );
  }

  const heading = "Check your booking";
  return (
    <ClinicLayout title={heading} pageKey="review" summary={<BookingSummary booking={booking} />}>
      <p className="clinic-step">Step 5 of 5</p>
      <h1>{heading}</h1>
      <SummaryList
        rows={bookingRows(
          {
            clinicId: booking.clinicId,
            appointmentTypeId: booking.appointmentTypeId,
            practitionerId: booking.practitionerId,
            slotId: booking.hold.slotId,
            contact: booking.contact,
            access: booking.access,
          },
          true,
        )}
      />
      <p>{slotHeldNotice()} Confirm before the hold ends to keep this time.</p>
      <div className="aegis-button-row">
        <Button
          onClick={() => {
            const outcome = confirm();
            if (outcome) navigate("/book/card");
          }}
        >
          Confirm booking
        </Button>
      </div>
    </ClinicLayout>
  );
}
