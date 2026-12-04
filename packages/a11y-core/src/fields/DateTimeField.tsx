import { useState } from "react";
import { FieldError, FieldHint, assertLabel, describedBy, useFieldIds } from "./field-parts";

export interface DateTimeValue {
  /** ISO date, YYYY-MM-DD, or empty. */
  date: string;
  /** 24-hour time, HH:MM, or empty. */
  time: string;
}

export interface DateTimeFieldProps {
  /** Visible group label, rendered as the fieldset legend. Must not be empty. */
  label: string;
  name: string;
  id?: string | undefined;
  value?: DateTimeValue | undefined;
  defaultValue?: DateTimeValue | undefined;
  onChange?: ((value: DateTimeValue) => void) | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  dateLabel?: string | undefined;
  timeLabel?: string | undefined;
  min?: string | undefined;
  max?: string | undefined;
}

const EMPTY: DateTimeValue = { date: "", time: "" };

/** A date and a time entered with the browser's native, keyboard-operable controls. */
export function DateTimeField({
  label,
  name,
  id,
  value,
  defaultValue,
  onChange,
  hint,
  error,
  dateLabel = "Date",
  timeLabel = "Time",
  min,
  max,
}: DateTimeFieldProps) {
  assertLabel(label, "DateTimeField");
  assertLabel(dateLabel, "DateTimeField date part");
  assertLabel(timeLabel, "DateTimeField time part");
  const ids = useFieldIds(id);
  const [uncontrolled, setUncontrolled] = useState<DateTimeValue>(defaultValue ?? EMPTY);
  const current = value ?? uncontrolled;
  const timeId = `${ids.control}-time`;
  const description = describedBy(hint && ids.hint, error && ids.error);

  const update = (part: Partial<DateTimeValue>): void => {
    const next = { ...current, ...part };
    if (value === undefined) setUncontrolled(next);
    onChange?.(next);
  };

  return (
    <fieldset className={error ? "aegis-field aegis-field--error" : "aegis-field"} aria-describedby={description}>
      <legend className="aegis-field__legend">{label}</legend>
      <FieldHint id={ids.hint} hint={hint} />
      <FieldError id={ids.error} error={error} />
      <div className="aegis-datetime">
        <div className="aegis-datetime__part">
          <label className="aegis-datetime__label" htmlFor={ids.control}>
            {dateLabel}
          </label>
          <input
            className="aegis-input"
            type="date"
            id={ids.control}
            name={`${name}-date`}
            value={current.date}
            min={min}
            max={max}
            onChange={(event) => update({ date: event.target.value })}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <div className="aegis-datetime__part">
          <label className="aegis-datetime__label" htmlFor={timeId}>
            {timeLabel}
          </label>
          <input
            className="aegis-input"
            type="time"
            id={timeId}
            name={`${name}-time`}
            value={current.time}
            onChange={(event) => update({ time: event.target.value })}
            aria-invalid={error ? true : undefined}
          />
        </div>
      </div>
    </fieldset>
  );
}
