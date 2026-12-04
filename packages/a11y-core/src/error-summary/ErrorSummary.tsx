import { useEffect, useId, useRef, type MouseEvent } from "react";

export interface ErrorSummaryItem {
  /** The `id` of the field (or group) the message belongs to. */
  fieldId: string;
  message: string;
}

export interface ErrorSummaryProps {
  errors: readonly ErrorSummaryItem[];
  title?: string | undefined;
  /**
   * Changes whenever a submit fails, so focus moves to the summary again
   * even if the list of errors is the same as last time.
   */
  focusKey?: number | undefined;
}

const FOCUSABLE = "input, select, textarea, button, [tabindex]:not([tabindex='-1'])";

/** Moves focus to the field, or to the first control inside a group. */
const focusField = (fieldId: string): void => {
  const target = document.getElementById(fieldId);
  if (!target) return;
  const control = target.matches(FOCUSABLE) ? target : target.querySelector<HTMLElement>(FOCUSABLE);
  (control ?? target).focus();
  if (typeof target.scrollIntoView === "function") target.scrollIntoView({ block: "center" });
};

/**
 * Shown at the top of a form after a failed submit. It takes focus, lists
 * every error and links each one to its field.
 */
export function ErrorSummary({ errors, title = "There is a problem", focusKey }: ErrorSummaryProps) {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (errors.length > 0) ref.current?.focus();
    // Focus again on every failed submit, signalled by focusKey.
  }, [errors.length, focusKey]);

  if (errors.length === 0) return null;

  const onLinkClick = (event: MouseEvent<HTMLAnchorElement>, fieldId: string): void => {
    event.preventDefault();
    focusField(fieldId);
  };

  return (
    <section ref={ref} className="aegis-error-summary" aria-labelledby={titleId} tabIndex={-1}>
      <h2 id={titleId} className="aegis-error-summary__title">
        {title}
      </h2>
      <ul className="aegis-error-summary__list">
        {errors.map((error) => (
          <li key={error.fieldId}>
            <a href={`#${error.fieldId}`} onClick={(event) => onLinkClick(event, error.fieldId)}>
              {error.message}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
