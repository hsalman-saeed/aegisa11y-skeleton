import type { ReactNode } from "react";
import { Link } from "../router/Router";

export interface SummaryRow {
  key: string;
  value: ReactNode;
  /** Optional change link. The visible text is "Change"; the key is added for screen readers. */
  changeTo?: string | undefined;
  /** Runs before navigating to `changeTo`. */
  onChange?: (() => void) | undefined;
}

export interface SummaryListProps {
  rows: readonly SummaryRow[];
}

/** A description list of answers, used on check-your-answers and confirmation pages. */
export function SummaryList({ rows }: SummaryListProps) {
  return (
    <dl className="aegis-summary-list">
      {rows.map((row) => (
        <div key={row.key} className="aegis-summary-list__row">
          <dt className="aegis-summary-list__key">{row.key}</dt>
          <dd className="aegis-summary-list__value">{row.value}</dd>
          {row.changeTo ? (
            <dd className="aegis-summary-list__action">
              <Link to={row.changeTo} onNavigate={row.onChange}>
                Change<span className="aegis-visually-hidden"> {row.key.toLowerCase()}</span>
              </Link>
            </dd>
          ) : null}
        </div>
      ))}
    </dl>
  );
}
