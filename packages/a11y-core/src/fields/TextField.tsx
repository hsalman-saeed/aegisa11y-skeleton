import { useState, type ChangeEvent } from "react";
import { FieldCounter, FieldError, FieldHint, assertLabel, describedBy, useFieldIds } from "./field-parts";

export interface TextFieldProps {
  /** Visible label, bound to the input with `for` and `id`. Must not be empty. */
  label: string;
  name: string;
  id?: string | undefined;
  type?: "text" | "email" | "tel" | "search" | undefined;
  /** Controlled value. Leave unset for an uncontrolled field. */
  value?: string | undefined;
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  onBlur?: (() => void) | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
  autoComplete?: string | undefined;
  inputMode?: "text" | "email" | "tel" | "numeric" | "search" | undefined;
  spellCheck?: boolean | undefined;
  /** When set with `counterText`, shows a live character count. */
  maxLength?: number | undefined;
  counterText?: ((used: number) => string) | undefined;
}

export function TextField({
  label,
  name,
  id,
  type = "text",
  value,
  defaultValue,
  onChange,
  onBlur,
  hint,
  error,
  required,
  autoComplete,
  inputMode,
  spellCheck,
  maxLength,
  counterText,
}: TextFieldProps) {
  assertLabel(label, "TextField");
  const ids = useFieldIds(id);
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? "");
  const current = value ?? uncontrolled;
  const showCounter = maxLength !== undefined && counterText !== undefined;

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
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
      <input
        className="aegis-input"
        id={ids.control}
        name={name}
        type={type}
        value={current}
        onChange={handleChange}
        onBlur={onBlur}
        aria-describedby={describedBy(hint && ids.hint, error && ids.error, showCounter && ids.counter)}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        autoComplete={autoComplete}
        inputMode={inputMode}
        spellCheck={spellCheck}
      />
      {showCounter ? <FieldCounter id={ids.counter} used={current.length} max={maxLength} text={counterText} /> : null}
    </div>
  );
}

/** The general field used in examples and snippets; identical to TextField. */
export const Field = TextField;
