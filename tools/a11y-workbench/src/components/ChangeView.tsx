export type DiffRow = { kind: "same" | "added" | "removed"; text: string };

/** Line diff by longest common subsequence. Inputs are capped by the snippet limit, so this stays small. */
export const diffLines = (before: string, after: string): DiffRow[] => {
  const a = before.split("\n");
  const b = after.split("\n");
  const n = a.length;
  const m = b.length;
  const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const row = table[i] as number[];
      row[j] = a[i] === b[j] ? (table[i + 1]?.[j + 1] ?? 0) + 1 : Math.max(table[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rows.push({ kind: "same", text: a[i] ?? "" });
      i += 1;
      j += 1;
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      rows.push({ kind: "removed", text: a[i] ?? "" });
      i += 1;
    } else {
      rows.push({ kind: "added", text: b[j] ?? "" });
      j += 1;
    }
  }
  while (i < n) rows.push({ kind: "removed", text: a[i++] ?? "" });
  while (j < m) rows.push({ kind: "added", text: b[j++] ?? "" });
  return rows;
};

const PREFIX = { same: "  ", added: "+ ", removed: "- " } as const;
const SPOKEN = { same: "", added: "Added: ", removed: "Removed: " } as const;

/** Before and after, line by line. Added and removed lines carry a sign and a spoken label, not only colour. */
export function ChangeView({ before, after, label }: { before: string; after: string; label: string }) {
  const rows = diffLines(before, after);
  const added = rows.filter((r) => r.kind === "added").length;
  const removed = rows.filter((r) => r.kind === "removed").length;
  return (
    <figure className="wb-change">
      <figcaption>
        {label}: {added} {added === 1 ? "line" : "lines"} added, {removed} {removed === 1 ? "line" : "lines"} removed.
      </figcaption>
      <pre className="wb-code" tabIndex={0} aria-label={`${label}, line by line`}>
        {rows.map((row, index) => (
          <span key={index} className={`wb-change__line wb-change__line--${row.kind}`}>
            {SPOKEN[row.kind] ? <span className="aegis-visually-hidden">{SPOKEN[row.kind]}</span> : null}
            <span aria-hidden="true">{PREFIX[row.kind]}</span>
            {row.text}
            {"\n"}
          </span>
        ))}
      </pre>
    </figure>
  );
}
