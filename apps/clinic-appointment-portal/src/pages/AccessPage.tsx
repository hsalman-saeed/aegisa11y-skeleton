import {
  ACCESS_NOTE_MAX_CHARS,
  Button,
  CheckboxGroupField,
  ErrorSummary,
  SelectField,
  TextAreaField,
  accessNoteCounter,
  useRouter,
  type ErrorSummaryItem,
} from "@aegis/a11y-core";
import { useState, type FormEvent } from "react";
import { BookingSummary } from "../components/BookingSummary";
import { HoldGuard } from "../components/HoldGuard";
import { ACCOMMODATION_OPTIONS, INTERPRETER_LANGUAGES, type AccommodationOption } from "../fixtures/clinic-fixtures";
import { ClinicLayout } from "../layout/ClinicLayout";
import { useClinic } from "../state/ClinicStore";
import { EMPTY_ACCESS, FIELD_IDS, needsLanguage, validateAccess, type AccessNeeds } from "../state/validation";

const GROUPS: readonly { id: string; label: AccommodationOption["group"] }[] = [
  { id: "needs-communication", label: "Communication" },
  { id: "needs-getting-around", label: "Getting around" },
  { id: "needs-environment", label: "Environment" },
];

const ORDER = [FIELD_IDS.needs, FIELD_IDS.language, FIELD_IDS.note];

export function AccessPage() {
  const { booking, send } = useClinic();
  const { navigate } = useRouter();
  const [values, setValues] = useState<AccessNeeds>(booking.access ?? EMPTY_ACCESS);
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const message = (id: string) => errors.find((e) => e.fieldId === id)?.message;

  if (booking.hold === null) return <HoldGuard pageKey="access" expired={booking.notice === "expired"} />;
  if (booking.contact === null) {
    return <HoldGuard pageKey="access" expired={false} />;
  }

  const save = (access: AccessNeeds): boolean => {
    const found = validateAccess(access);
    const items = ORDER.filter((id) => found[id] !== undefined).map((id) => ({ fieldId: id, message: found[id] ?? "" }));
    setErrors(items);
    if (items.length > 0) {
      setAttempt((n) => n + 1);
      return false;
    }
    send({ type: "SAVE_ACCESS", access });
    navigate("/book/check");
    return true;
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    save(values);
  };

  const setGroup = (group: AccommodationOption["group"], chosen: string[]): void => {
    const others = values.needs.filter((id) => ACCOMMODATION_OPTIONS.find((o) => o.id === id)?.group !== group);
    const needs = ACCOMMODATION_OPTIONS.map((o) => o.id).filter((id) => others.includes(id) || chosen.includes(id));
    setValues({ ...values, needs, language: needsLanguage(needs) ? values.language : "" });
  };

  const heading = "Support at your visit (optional)";
  return (
    <ClinicLayout title={`${errors.length > 0 ? "Error: " : ""}${heading}`} pageKey="access" summary={<BookingSummary booking={booking} />}>
      <ErrorSummary errors={errors} focusKey={attempt} />
      <p className="clinic-step">Step 4 of 5</p>
      <h1>{heading}</h1>
      <p>Tell us what would make your visit easier. You do not have to give a reason.</p>
      <form noValidate onSubmit={onSubmit}>
        {GROUPS.map((group) => (
          <CheckboxGroupField
            key={group.id}
            label={group.label}
            name={group.id}
            id={group.id}
            options={ACCOMMODATION_OPTIONS.filter((o) => o.group === group.label).map((o) => ({ value: o.id, label: o.label }))}
            value={values.needs.filter((id) => ACCOMMODATION_OPTIONS.find((o) => o.id === id)?.group === group.label)}
            error={group.id === FIELD_IDS.needs ? message(FIELD_IDS.needs) : undefined}
            onChange={(chosen) => setGroup(group.label, chosen)}
          />
        ))}
        {needsLanguage(values.needs) ? (
          <SelectField
            label="Which language do you need an interpreter for?"
            name="language"
            id={FIELD_IDS.language}
            options={INTERPRETER_LANGUAGES.map((l) => ({ value: l, label: l }))}
            value={values.language}
            error={message(FIELD_IDS.language)}
            required
            onChange={(language) => setValues({ ...values, language })}
          />
        ) : null}
        <TextAreaField
          label="Anything else we should arrange? (optional)"
          name="access-note"
          id={FIELD_IDS.note}
          hint="For example, a longer gap between people in the waiting area."
          rows={3}
          value={values.note}
          error={message(FIELD_IDS.note)}
          maxLength={ACCESS_NOTE_MAX_CHARS}
          counterText={accessNoteCounter}
          onChange={(note) => setValues({ ...values, note })}
        />
        <div className="aegis-button-row">
          <Button type="submit">Continue</Button>
          <Button variant="secondary" onClick={() => save(EMPTY_ACCESS)}>
            Skip, I do not need support
          </Button>
          <Button variant="secondary" onClick={() => navigate("/book/details")}>
            Back
          </Button>
        </div>
      </form>
    </ClinicLayout>
  );
}
