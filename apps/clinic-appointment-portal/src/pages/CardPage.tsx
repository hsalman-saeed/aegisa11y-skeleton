import { Button, Link, Notice, RECORD_NOT_SAVED, RECORD_SAVED_ON_DEVICE, useRouter } from "@aegis/a11y-core";
import { VisitCard } from "../components/VisitCard";
import { ClinicLayout } from "../layout/ClinicLayout";
import { useClinic } from "../state/ClinicStore";

export function CardPage() {
  const { booking, lastConfirmation, send } = useClinic();
  const { navigate } = useRouter();
  const record = booking.booking;

  if (record === null) {
    return (
      <ClinicLayout title="No booking to show yet" pageKey="card">
        <h1>No booking to show yet</h1>
        <p>
          <Link to="/book">Book an appointment</Link> or <Link to="/manage">find an existing booking</Link>.
        </p>
      </ClinicLayout>
    );
  }

  const saved = lastConfirmation?.saved ?? true;
  return (
    <ClinicLayout title="Booking confirmed" pageKey="card">
      <h1>Booking confirmed</h1>
      <div className="aegis-no-print">
        {saved ? (
          <Notice tone="success" label="Saved">
            {RECORD_SAVED_ON_DEVICE}
          </Notice>
        ) : (
          <Notice tone="warning" label="Not saved on this device">
            {RECORD_NOT_SAVED}
          </Notice>
        )}
      </div>
      <VisitCard record={record} />
      <div className="aegis-button-row aegis-no-print">
        <Button onClick={() => window.print()}>Print this card</Button>
        <Button
          variant="secondary"
          onClick={() => {
            send({ type: "RESET" });
            navigate("/book");
          }}
        >
          Book another appointment
        </Button>
      </div>
      <p className="aegis-no-print aegis-standalone-link">
        <Link to="/manage">Change or cancel this booking</Link>
      </p>
    </ClinicLayout>
  );
}
