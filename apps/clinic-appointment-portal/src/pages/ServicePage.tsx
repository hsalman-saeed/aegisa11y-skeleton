import { Button, ErrorSummary, SelectField, useRouter, type ErrorSummaryItem } from "@aegis/a11y-core";
import { useState, type FormEvent } from "react";
import { BookingSummary } from "../components/BookingSummary";
import { APPOINTMENT_TYPES, CLINICS } from "../fixtures/clinic-fixtures";
import { ClinicLayout } from "../layout/ClinicLayout";
import { useClinic } from "../state/ClinicStore";
import { FIELD_IDS } from "../state/validation";

export function ServicePage() {
  const { booking, send } = useClinic();
  const { navigate } = useRouter();
  const [clinicId, setClinicId] = useState(booking.clinicId);
  const [typeId, setTypeId] = useState(booking.appointmentTypeId);
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const message = (id: string) => errors.find((e) => e.fieldId === id)?.message;

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const found: ErrorSummaryItem[] = [];
    if (!CLINICS.some((c) => c.id === clinicId)) found.push({ fieldId: FIELD_IDS.clinicId, message: "Select a clinic" });
    if (!APPOINTMENT_TYPES.some((t) => t.id === typeId)) {
      found.push({ fieldId: FIELD_IDS.appointmentTypeId, message: "Select an appointment type" });
    }
    setErrors(found);
    if (found.length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    send({ type: "SELECT_SERVICE", clinicId, appointmentTypeId: typeId });
    navigate("/book/time");
  };

  const heading = "Choose a clinic and appointment type";
  return (
    <ClinicLayout title={`${errors.length > 0 ? "Error: " : ""}${heading}`} pageKey="service" summary={<BookingSummary booking={booking} />}>
      <ErrorSummary errors={errors} focusKey={attempt} />
      <p className="clinic-step">Step 1 of 5</p>
      <h1>{heading}</h1>
      <form noValidate onSubmit={onSubmit}>
        <SelectField
          label="Clinic"
          name="clinic"
          id={FIELD_IDS.clinicId}
          options={CLINICS.map((c) => ({ value: c.id, label: c.name }))}
          value={clinicId}
          error={message(FIELD_IDS.clinicId)}
          required
          onChange={setClinicId}
        />
        <SelectField
          label="Appointment type"
          name="appointment-type"
          id={FIELD_IDS.appointmentTypeId}
          hint="Choose a long appointment if you need more time to talk or to use an interpreter."
          options={APPOINTMENT_TYPES.map((t) => ({ value: t.id, label: `${t.label} (${t.durationMinutes} minutes)` }))}
          value={typeId}
          error={message(FIELD_IDS.appointmentTypeId)}
          required
          onChange={setTypeId}
        />
        <div className="aegis-button-row">
          <Button type="submit">Continue</Button>
        </div>
      </form>
    </ClinicLayout>
  );
}
