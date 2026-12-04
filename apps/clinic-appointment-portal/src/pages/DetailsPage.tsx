import { Button, ErrorSummary, TextField, useRouter, type ErrorSummaryItem } from "@aegis/a11y-core";
import { useState, type FormEvent } from "react";
import { BookingSummary } from "../components/BookingSummary";
import { HoldGuard } from "../components/HoldGuard";
import { ClinicLayout } from "../layout/ClinicLayout";
import { useClinic } from "../state/ClinicStore";
import { EMPTY_CONTACT, FIELD_IDS, validateContact, type Contact } from "../state/validation";

const ORDER = [FIELD_IDS.fullName, FIELD_IDS.email, FIELD_IDS.phone];

export function DetailsPage() {
  const { booking, send } = useClinic();
  const { navigate } = useRouter();
  const [values, setValues] = useState<Contact>(booking.contact ?? EMPTY_CONTACT);
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const message = (id: string) => errors.find((e) => e.fieldId === id)?.message;

  if (booking.hold === null) return <HoldGuard pageKey="details" expired={booking.notice === "expired"} />;

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const found = validateContact(values);
    const items = ORDER.filter((id) => found[id] !== undefined).map((id) => ({ fieldId: id, message: found[id] ?? "" }));
    setErrors(items);
    if (items.length > 0) {
      setAttempt((n) => n + 1);
      return;
    }
    send({ type: "SAVE_CONTACT", contact: values });
    navigate("/book/access");
  };

  const heading = "Your contact details";
  return (
    <ClinicLayout title={`${errors.length > 0 ? "Error: " : ""}${heading}`} pageKey="details" summary={<BookingSummary booking={booking} />}>
      <ErrorSummary errors={errors} focusKey={attempt} />
      <p className="clinic-step">Step 3 of 5</p>
      <h1>{heading}</h1>
      <p>We use these only to confirm or change the booking. Use made-up details in this demo.</p>
      <form noValidate onSubmit={onSubmit}>
        <TextField
          label="Full name"
          name="full-name"
          id={FIELD_IDS.fullName}
          autoComplete="name"
          spellCheck={false}
          value={values.fullName}
          error={message(FIELD_IDS.fullName)}
          required
          onChange={(fullName) => setValues({ ...values, fullName })}
        />
        <TextField
          label="Email address"
          name="email"
          id={FIELD_IDS.email}
          type="email"
          autoComplete="email"
          spellCheck={false}
          hint="We send the booking reference here in a real service."
          value={values.email}
          error={message(FIELD_IDS.email)}
          required
          onChange={(email) => setValues({ ...values, email })}
        />
        <TextField
          label="Phone number (optional)"
          name="phone"
          id={FIELD_IDS.phone}
          type="tel"
          autoComplete="tel"
          hint="Only if you would like a call about changes."
          value={values.phone}
          error={message(FIELD_IDS.phone)}
          onChange={(phone) => setValues({ ...values, phone })}
        />
        <div className="aegis-button-row">
          <Button type="submit">Continue</Button>
          <Button variant="secondary" onClick={() => navigate("/book/time")}>
            Back
          </Button>
        </div>
      </form>
    </ClinicLayout>
  );
}
