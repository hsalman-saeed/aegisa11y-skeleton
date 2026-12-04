import { useState, type ChangeEvent } from "react";
import { FieldCounter, FieldError, FieldHint, assertLabel, describedBy, useFieldIds } from "./field-parts";

export interface TextAreaFieldProps {
  /** Visible label, bound to the textarea. Must not be empty. */
  label: string;
  name: string;
  id?: string | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  rows?: number | undefined;
  maxLength?: number | undefined;
  counterText?: ((used: number) => string) | undefined;
}

export function TextAreaField({
  label,
  name,
  id,
  value,
  defaultValue,
  onChange,
  hint,
  error,
  required,
  rows = 5,
  maxLength,
  counterText,
}: TextAreaFieldProps) {
  assertLabel(label, "TextAreaField");
  const ids = useFieldIds(id);
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? "");
  const current = value ?? uncontrolled;
  const showCounter = maxLength !== undefined && counterText !== undefined;

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    if (value === undefined) setUncontrolled(event.target.value);
    onChange?.(event.target.value);
  };

  return (
    <div className={error ? "aegis-field aegis-field--error" : "aegis-field"}>
      <label className="aegis-field__label" htmlFor={ids.control}>
        {label}
      </label>
      <FieldHint id={ids.hint} hint={hint} />
      <FieldError id={ids.error} error={error} />
      <textarea
        className="aegis-textarea"
        id={ids.control}
        name={name}
        rows={rows}
        value={current}
        onChange={handleChange}
        aria-describedby={describedBy(hint && ids.hint, error && ids.error, showCounter && ids.counter)}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
      />
      {showCounter ? <FieldCounter id={ids.counter} used={current.length} max={maxLength} text={counterText} /> : null}
    </div>
  );
}
