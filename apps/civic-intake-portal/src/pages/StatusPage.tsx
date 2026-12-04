import { Button, SelectField, TextField, useAnnounce, useMediaQuery } from "@aegis/a11y-core";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, NEIGHBOURHOODS, SEVERITIES, type ReportStatus, type SeededReport } from "../fixtures/civic-fixtures";
import { CivicLayout } from "../layout/CivicLayout";
import { useCivic } from "../state/CivicStore";

/** Below 600 CSS pixels the board shows a stacked list instead of a table. */
export const NARROW_QUERY = "(max-width: 599px)";

const STATUSES: readonly ReportStatus[] = ["Received", "Routed", "In progress", "Resolved"];

interface Filters {
  neighbourhood: string;
  status: string;
  search: string;
}

const EMPTY_FILTERS: Filters = { neighbourhood: "", status: "", search: "" };

const categoryName = (id: string): string => CATEGORIES.find((c) => c.id === id)?.name ?? "Something else";
const neighbourhoodName = (id: string): string => NEIGHBOURHOODS.find((n) => n.id === id)?.name ?? "Unknown";
const severityLabel = (id: string): string => SEVERITIES.find((s) => s.id === id)?.label ?? "Medium";

const formatDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const countText = (shown: number, total: number): string =>
  shown === total ? `Showing all ${total} reports` : `Showing ${shown} of ${total} reports`;

const COLUMNS = ["Tracking ID", "Category", "Neighbourhood", "Priority", "Status", "Last update", "Summary"] as const;

const cells = (r: SeededReport): readonly string[] => [
  r.trackingId,
  categoryName(r.categoryId),
  neighbourhoodName(r.neighbourhoodId),
  severityLabel(r.severity),
  r.status,
  formatDate(r.lastUpdate),
  r.summary,
];

export function StatusPage() {
  const { allReports } = useCivic();
  const announce = useAnnounce();
  const narrow = useMediaQuery(NARROW_QUERY);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  const sorted = useMemo(
    () => [...allReports].sort((a, b) => b.lastUpdate.localeCompare(a.lastUpdate) || a.trackingId.localeCompare(b.trackingId)),
    [allReports],
  );

  const shown = useMemo(() => {
    const term = filters.search.trim().toLowerCase();
    return sorted.filter(
      (r) =>
        (filters.neighbourhood === "" || r.neighbourhoodId === filters.neighbourhood) &&
        (filters.status === "" || r.status === filters.status) &&
        (term === "" || r.trackingId.toLowerCase().includes(term) || r.summary.toLowerCase().includes(term)),
    );
  }, [sorted, filters]);

  const message = shown.length === 0 ? "No reports match these filters." : countText(shown.length, sorted.length);

  // Announce the result count when the filters change, not on arrival.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    announce(message);
  }, [message, announce]);

  const filtered = filters.neighbourhood !== "" || filters.status !== "" || filters.search !== "";

  return (
    <CivicLayout title="Public status board" pageKey="status">
      <h1>Public status board</h1>
      <p>Made-up reports from this demo city, plus any you have sent from this device.</p>
      <form className="civic-filters" role="search" aria-label="Filter reports" onSubmit={(e) => e.preventDefault()}>
        <SelectField
          label="Neighbourhood"
          name="filter-neighbourhood"
          id="filter-neighbourhood"
          placeholder="All neighbourhoods"
          options={NEIGHBOURHOODS.map((n) => ({ value: n.id, label: n.name }))}
          value={filters.neighbourhood}
          onChange={(neighbourhood) => setFilters({ ...filters, neighbourhood })}
        />
        <SelectField
          label="Status"
          name="filter-status"
          id="filter-status"
          placeholder="All statuses"
          options={STATUSES.map((s) => ({ value: s, label: s }))}
          value={filters.status}
          onChange={(status) => setFilters({ ...filters, status })}
        />
        <TextField
          label="Search"
          name="filter-search"
          id="filter-search"
          type="search"
          hint="Tracking ID or words from the summary."
          value={filters.search}
          onChange={(search) => setFilters({ ...filters, search })}
        />
        <div className="civic-filters__actions">
          <Button variant="secondary" disabled={!filtered} disabledReason="No filters are set." onClick={() => setFilters(EMPTY_FILTERS)}>
            Clear filters
          </Button>
        </div>
      </form>

      <p className="civic-result-count" id="result-count">
        {message}
      </p>

      {shown.length === 0 ? (
        <div className="civic-empty">
          <h2>No matching reports</h2>
          <p>Try another neighbourhood or status, or clear the filters.</p>
        </div>
      ) : narrow ? (
        <ul className="civic-report-list" aria-labelledby="result-count">
          {shown.map((r) => (
            <li key={r.trackingId} className="civic-report-card">
              <h2 className="civic-report-card__title">{r.trackingId}</h2>
              <dl className="civic-report-card__fields">
                {COLUMNS.slice(1).map((column, index) => (
                  <div key={column} className="civic-report-card__row">
                    <dt>{column}</dt>
                    <dd>{cells(r)[index + 1]}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className="civic-table-wrap" role="region" aria-label="Reports table" tabIndex={0}>
          <table className="civic-table">
            <caption className="aegis-visually-hidden">Reports, newest update first</caption>
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.trackingId}>
                  {cells(r).map((value, index) =>
                    index === 0 ? (
                      <th key={COLUMNS[index]} scope="row">
                        {value}
                      </th>
                    ) : (
                      <td key={COLUMNS[index]}>{value}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </CivicLayout>
  );
}
