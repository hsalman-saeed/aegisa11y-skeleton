import { useId } from "react";

/** Shared pieces for every field: ids, label checks and hint, error and counter text. */

export const assertLabel = (label: string, component: string): void => {
  if (typeof label !== "string" || label.trim().length === 0) {
    throw new Error(`${component} needs a non-empty visible label.`);
  }
};

export interface FieldIds {
  control: string;
  hint: string;
  error: string;
  counter: string;
}

export const useFieldIds = (id: string | undefined): FieldIds => {
  const generated = useId();
  const control = id ?? `field-${generated.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return {
    control,
    hint: `${control}-hint`,
    error: `${control}-error`,
    counter: `${control}-counter`,
  };
};

/** Joins the ids of the descriptions that are present, in reading order. */
export const describedBy = (...ids: (string | false | undefined)[]): string | undefined => {
  const present = ids.filter((value): value is string => typeof value === "string" && value.length > 0);
  return present.length > 0 ? present.join(" ") : undefined;
};

export function FieldHint({ id, hint }: { id: string; hint: string | undefined }) {
  if (!hint) return null;
  return (
    <p id={id} className="aegis-field__hint">
      {hint}
    </p>
  );
}

export function FieldError({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={id} className="aegis-field__error">
      <span className="aegis-visually-hidden">Error: </span>
      {error}
    </p>
  );
}

export interface CounterProps {
  id: string;
  used: number;
  max: number;
  text: (used: number) => string;
}

/** Visible character count. Over the limit it turns bold and error-coloured and says so in words. */
export function FieldCounter({ id, used, max, text }: CounterProps) {
  const over = used > max;
  return (
    <p id={id} className={over ? "aegis-field__counter aegis-field__counter--over" : "aegis-field__counter"} aria-live="polite">
      {text(used)}
      {over ? " (too many)" : ""}
    </p>
  );
}
