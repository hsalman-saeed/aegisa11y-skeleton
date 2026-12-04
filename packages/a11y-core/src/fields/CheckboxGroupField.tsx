import { useState } from "react";
import { FieldError, FieldHint, assertLabel, describedBy, useFieldIds } from "./field-parts";

export interface CheckboxOption {
  value: string;
  label: string;
}

export interface CheckboxGroupFieldProps {
  /** Visible group label, rendered as the fieldset legend. Must not be empty. */
  label: string;
  name: string;
  options: readonly CheckboxOption[];
  id?: string | undefined;
  value?: readonly string[] | undefined;
  defaultValue?: readonly string[] | undefined;
  onChange?: ((value: string[]) => void) | undefined;
  hint?: string | undefined;
  error?: string | undefined;
}

/** A group of checkboxes inside a fieldset, so the group label is announced with each option. */
export function CheckboxGroupField({
  label,
  name,
  options,
  id,
  value,
  defaultValue,
  onChange,
  hint,
  error,
}: CheckboxGroupFieldProps) {
  assertLabel(label, "CheckboxGroupField");
  const ids = useFieldIds(id);
  const [uncontrolled, setUncontrolled] = useState<readonly string[]>(defaultValue ?? []);
  const current = value ?? uncontrolled;

  const toggle = (optionValue: string, checked: boolean): void => {
    const next = checked
      ? options.map((o) => o.value).filter((v) => v === optionValue || current.includes(v))
      : current.filter((v) => v !== optionValue);
    if (value === undefined) setUncontrolled(next);
    onChange?.(next);
  };

  return (
    <fieldset
      id={ids.control}
      className={error ? "aegis-field aegis-field--error" : "aegis-field"}
      aria-describedby={describedBy(hint && ids.hint, error && ids.error)}
    >
      <legend className="aegis-field__legend">{label}</legend>
      <FieldHint id={ids.hint} hint={hint} />
      <FieldError id={ids.error} error={error} />
      <ul className="aegis-checkbox-list">
        {options.map((option, index) => {
          const optionId = `${ids.control}-${index}`;
          return (
            <li key={option.value} className="aegis-checkbox">
              <input
                className="aegis-checkbox__input"
                type="checkbox"
                id={optionId}
                name={name}
                value={option.value}
                checked={current.includes(option.value)}
                onChange={(event) => toggle(option.value, event.target.checked)}
                aria-invalid={error ? true : undefined}
              />
              <label className="aegis-checkbox__label" htmlFor={optionId}>
                {option.label}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
