import { useState, type ChangeEvent } from "react";
import { FieldError, FieldHint, assertLabel, describedBy, useFieldIds } from "./field-parts";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps {
  /** Visible label, bound to the select. Must not be empty. */
  label: string;
  name: string;
  options: readonly SelectOption[];
  id?: string | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  /** Text of the empty first option. Set to null to leave it out. */
  placeholder?: string | null | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean | undefined;
}

export function SelectField({
  label,
  name,
  options,
  id,
  value,
  defaultValue,
  onChange,
  placeholder = "Choose an option",
  hint,
  error,
  required,
}: SelectFieldProps) {
  assertLabel(label, "SelectField");
  const ids = useFieldIds(id);
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? "");
  const current = value ?? uncontrolled;

  const handleChange = (event: ChangeEvent<HTMLSelectElement>): void => {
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
      <select
        className="aegis-select"
        id={ids.control}
        name={name}
        value={current}
        onChange={handleChange}
        aria-describedby={describedBy(hint && ids.hint, error && ids.error)}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
      >
        {placeholder !== null ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
