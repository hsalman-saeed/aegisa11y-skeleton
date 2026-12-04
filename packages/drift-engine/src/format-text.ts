import type { DriftReport } from "./analyze.ts";

/** Human-readable report for terminals and hook output. Deterministic, like the JSON form. */
export const formatText = (report: DriftReport): string => {
  const lines: string[] = [];
  for (const f of report.findings) {
    const wcag = f.wcag ? ` [WCAG ${f.wcag}]` : "";
    lines.push(`${f.path}:${f.line}:${f.column} ${f.severity} ${f.rule}${wcag}`);
    lines.push(`  ${f.message}`);
  }
  const blocking = report.findings.filter((f) => f.severity === "blocking").length;
  const advisory = report.findings.length - blocking;
  lines.push(
    `Drift check: ${report.scanned} files scanned, ${blocking} blocking and ${advisory} advisory findings.`,
    "Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.",
  );
  return `${lines.join("\n")}\n`;
};
