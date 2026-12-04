import {
  Button,
  DESCRIPTION_MAX_CHARS,
  DRAFT_DISCARDED,
  DRAFT_RESTORED,
  DateTimeField,
  ErrorSummary,
  LOCATION_MAX_CHARS,
  Link,
  Notice,
  STORAGE_UNAVAILABLE,
  SelectField,
  TextAreaField,
  TextField,
  URGENT_HAZARD_NOTICE,
  descriptionCounter,
  draftKeptForDays,
  locationCounter,
  useAnnounce,
  useRouter,
  type ErrorSummaryItem,
} from "@aegis/a11y-core";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CATEGORIES, NEIGHBOURHOODS, SEVERITIES, type RequestType, type SeverityId } from "../fixtures/civic-fixtures";
import { CivicLayout } from "../layout/CivicLayout";
import { useCivic } from "../state/CivicStore";
import type { ReportStep } from "../state/report-machine";
import {
  FIELD_IDS,
  validateDetails,
  validateLocation,
  validateType,
  type DetailsAnswers,
  type FieldErrors,
  type LocationAnswers,
  type TypeAnswers,
} from "../state/validation";

const STEP_HEADINGS: Record<1 | 2 | 3, string> = {
  1: "What do you want to report?",
  2: "Where is it and how serious is it?",
  3: "Tell us more about it",
};

const REQUEST_TYPES = [
  { value: "issue", label: "Report a problem" },
  { value: "permit", label: "Apply for a permit" },
] as const;

const toSummary = (errors: FieldErrors, order: readonly string[]): ErrorSummaryItem[] =>
  order.filter((id) => errors[id] !== undefined).map((id) => ({ fieldId: id, message: errors[id] ?? "" }));

interface StepProps {
  onErrors: (errors: ErrorSummaryItem[]) => void;
  errors: FieldErrors;
}

function TypeStep({ errors, onErrors }: StepProps) {
  const { report, dispatch } = useCivic();
  const [values, setValues] = useState<TypeAnswers>({
    requestType: report.answers.requestType,
    categoryId: report.answers.categoryId,
  });
  const categories = CATEGORIES.filter((c) => values.requestType === "" || c.requestType === values.requestType);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const found = validateType(values);
    onErrors(toSummary(found, [FIELD_IDS.requestType, FIELD_IDS.categoryId]));
    if (Object.keys(found).length === 0) dispatch({ type: "SAVE_TYPE", answers: values });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <SelectField
        label="What kind of request is this?"
        name="requestType"
        id={FIELD_IDS.requestType}
        options={REQUEST_TYPES}
        value={values.requestType}
        error={errors[FIELD_IDS.requestType]}
        required
        onChange={(value) => {
          const requestType = value as RequestType | "";
          const keep = CATEGORIES.some((c) => c.id === values.categoryId && c.requestType === requestType);
          setValues({ requestType, categoryId: keep ? values.categoryId : "" });
        }}
      />
      <SelectField
        label="Category"
        name="category"
        id={FIELD_IDS.categoryId}
        hint="Choose the closest match. Something else goes to General Services."
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
        value={values.categoryId}
        error={errors[FIELD_IDS.categoryId]}
        required
        onChange={(categoryId) => setValues({ ...values, categoryId })}
      />
      <div className="aegis-button-row">
        <Button type="submit">Continue</Button>
      </div>
    </form>
  );
}

function LocationStep({ errors, onErrors }: StepProps) {
  const { report, dispatch } = useCivic();
  const announce = useAnnounce();
  const [values, setValues] = useState<LocationAnswers>({
    location: report.answers.location,
    neighbourhoodId: report.answers.neighbourhoodId,
    severity: report.answers.severity,
    noticedDate: report.answers.noticedDate,
    noticedTime: report.answers.noticedTime,
  });
  const urgent = SEVERITIES.find((s) => s.id === values.severity)?.showsEmergencyNotice ?? false;

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const found = validateLocation(values);
    onErrors(toSummary(found, [FIELD_IDS.location, FIELD_IDS.neighbourhoodId, FIELD_IDS.severity, FIELD_IDS.noticed]));
    if (Object.keys(found).length === 0) dispatch({ type: "SAVE_LOCATION", answers: values });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <TextField
        label="Where is it?"
        name="location"
        id={FIELD_IDS.location}
        hint="A street name, landmark or nearest building."
        value={values.location}
        error={errors[FIELD_IDS.location]}
        required
        maxLength={LOCATION_MAX_CHARS}
        counterText={locationCounter}
        onChange={(location) => setValues({ ...values, location })}
      />
      <SelectField
        label="Neighbourhood"
        name="neighbourhood"
        id={FIELD_IDS.neighbourhoodId}
        options={NEIGHBOURHOODS.map((n) => ({ value: n.id, label: n.name }))}
        value={values.neighbourhoodId}
        error={errors[FIELD_IDS.neighbourhoodId]}
        required
        onChange={(neighbourhoodId) => setValues({ ...values, neighbourhoodId })}
      />
      <SelectField
        label="How serious is it?"
        name="severity"
        id={FIELD_IDS.severity}
        options={SEVERITIES.map((s) => ({ value: s.id, label: s.label }))}
        value={values.severity}
        error={errors[FIELD_IDS.severity]}
        required
        onChange={(value) => {
          const severity = value as SeverityId | "";
          setValues({ ...values, severity });
          if (SEVERITIES.find((s) => s.id === severity)?.showsEmergencyNotice) announce(URGENT_HAZARD_NOTICE);
        }}
      />
      {urgent ? (
        <Notice tone="warning" label="Urgent hazard" id="urgent-hazard-notice">
          {URGENT_HAZARD_NOTICE}
        </Notice>
      ) : null}
      <DateTimeField
        label="When did you notice it? (optional)"
        name="noticed"
        id={FIELD_IDS.noticed}
        hint="Leave both parts empty if you are not sure."
        value={{ date: values.noticedDate, time: values.noticedTime }}
        error={errors[FIELD_IDS.noticed]}
        onChange={({ date, time }) => setValues({ ...values, noticedDate: date, noticedTime: time })}
      />
      <div className="aegis-button-row">
        <Button type="submit">Continue</Button>
        <Button variant="secondary" onClick={() => dispatch({ type: "GO_TO_STEP", step: 1 })}>
          Back
        </Button>
      </div>
    </form>
  );
}

function DetailsStep({ errors, onErrors }: StepProps) {
  const { report, dispatch } = useCivic();
  const [values, setValues] = useState<DetailsAnswers>({
    description: report.answers.description,
    email: report.answers.email,
  });

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const found = validateDetails(values);
    onErrors(toSummary(found, [FIELD_IDS.description, FIELD_IDS.email]));
    if (Object.keys(found).length === 0) dispatch({ type: "SAVE_DETAILS", answers: values });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <TextAreaField
        label="Describe the problem"
        name="description"
        id={FIELD_IDS.description}
        hint="What is wrong and how it affects people using the street."
        value={values.description}
        error={errors[FIELD_IDS.description]}
        required
        maxLength={DESCRIPTION_MAX_CHARS}
        counterText={descriptionCounter}
        onChange={(description) => setValues({ ...values, description })}
      />
      <TextField
        label="Email address (optional)"
        name="email"
        id={FIELD_IDS.email}
        type="email"
        autoComplete="email"
        spellCheck={false}
        hint="Only if you want updates. Use a made-up address in this demo."
        value={values.email}
        error={errors[FIELD_IDS.email]}
        onChange={(email) => setValues({ ...values, email })}
      />
      <div className="aegis-button-row">
        <Button type="submit">Continue</Button>
        <Button variant="secondary" onClick={() => dispatch({ type: "GO_TO_STEP", step: 2 })}>
          Back
        </Button>
      </div>
    </form>
  );
}

export function ReportPage() {
  const { report, dispatch, draftNotice, dismissDraftNotice, storageAvailable } = useCivic();
  const { navigate } = useRouter();
  const announce = useAnnounce();
  const [summary, setSummary] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const previousStep = useRef<ReportStep>(report.step);

  const formStep = report.step === 4 ? 3 : report.step;

  useEffect(() => {
    if (draftNotice === "restored") announce(DRAFT_RESTORED);
    if (draftNotice === "discarded") announce(DRAFT_DISCARDED);
    // Announce once, on arrival.
  }, []);

  useEffect(() => {
    if (report.phase !== "Submitted" && (report.phase === "Reviewing" || report.phase === "DetailsEntered") && report.step === 4) {
      navigate("/report/check");
      return;
    }
    if (previousStep.current !== report.step) {
      previousStep.current = report.step;
      setSummary([]);
      dismissDraftNotice();
      const heading = document.querySelector<HTMLElement>("#main-content h1");
      heading?.focus();
    }
  }, [report.phase, report.step, navigate, dismissDraftNotice]);

  if (report.phase === "Submitted") {
    return (
      <CivicLayout title="You have already sent this report" pageKey="report">
        <h1>You have already sent this report</h1>
        <p>Your tracking ID is {report.trackingId}.</p>
        <Button onClick={() => dispatch({ type: "RESET" })}>Start a new report</Button>
      </CivicLayout>
    );
  }

  const heading = STEP_HEADINGS[formStep];
  const hasErrors = summary.length > 0;
  const errorMap: FieldErrors = Object.fromEntries(summary.map((e) => [e.fieldId, e.message]));
  const onErrors = (items: ErrorSummaryItem[]): void => {
    setSummary(items);
    if (items.length > 0) setAttempt((n) => n + 1);
  };

  return (
    <CivicLayout title={`${hasErrors ? "Error: " : ""}${heading} (step ${formStep} of 4)`} pageKey="report">
      {draftNotice === "restored" ? (
        <Notice tone="success" label="Draft restored">
          {`${DRAFT_RESTORED} ${draftKeptForDays()}`}
        </Notice>
      ) : null}
      {draftNotice === "discarded" ? (
        <Notice tone="warning" label="Draft not restored">
          {DRAFT_DISCARDED}
        </Notice>
      ) : null}
      {!storageAvailable ? (
        <Notice tone="info" label="Saving">
          {STORAGE_UNAVAILABLE}
        </Notice>
      ) : null}
      <ErrorSummary errors={summary} focusKey={attempt} />
      <p className="civic-step-count">Step {formStep} of 4</p>
      <h1 tabIndex={-1}>{heading}</h1>
      {formStep === 1 ? <TypeStep key="type" errors={errorMap} onErrors={onErrors} /> : null}
      {formStep === 2 ? <LocationStep key="location" errors={errorMap} onErrors={onErrors} /> : null}
      {formStep === 3 ? <DetailsStep key="details" errors={errorMap} onErrors={onErrors} /> : null}
      <p className="civic-aside-link">
        <Link to="/status">Leave the form and view the status board</Link>
      </p>
    </CivicLayout>
  );
}
