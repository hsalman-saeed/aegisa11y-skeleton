import { NO_FINDINGS, NOT_SAFE_TO_RENDER, CHECKS_INCOMPLETE, CHECKS_PASSED, SANDBOX_TIMED_OUT, checksFailed } from "@aegis/a11y-core";
import type { ChecksReport } from "../checks/checks";

export const checkResultCopy = (report: ChecksReport): string => {
  if (report.checkResult === "CHECKS_PASSED") return CHECKS_PASSED;
  if (report.checkResult === "CHECKS_FAILED") return checksFailed(report.problems);
  if (report.sandbox?.kind === "not_safe") return NOT_SAFE_TO_RENDER;
  if (report.sandbox?.kind === "timeout") return SANDBOX_TIMED_OUT;
  return `${CHECKS_INCOMPLETE} ${report.problems.join("; ")}.`;
};

const RESULT_LABEL = {
  CHECKS_PASSED: "Checks passed",
  CHECKS_FAILED: "Checks failed",
  CHECKS_INCOMPLETE: "Checks incomplete",
} as const;

/** Drift findings, render-safety reasons and sandbox results for one run. */
export function FindingsList({ report }: { report: ChecksReport }) {
  const { findings } = report.drift;
  const sandbox = report.sandbox;
  return (
    <div className="wb-findings">
      <p className="wb-result" data-result={report.checkResult}>
        <strong>{RESULT_LABEL[report.checkResult]}.</strong> {checkResultCopy(report)}
      </p>
      <h4>Drift findings</h4>
      {findings.length === 0 ? (
        <p>{NO_FINDINGS}</p>
      ) : (
        <ul className="wb-list">
          {findings.map((f) => (
            <li key={`${f.rule}-${f.path}-${f.line}-${f.column}`}>
              <code>{f.rule}</code> ({f.severity}) at line {f.line}, column {f.column}: {f.message}
              {f.wcag ? ` WCAG ${f.wcag}.` : ""}
            </li>
          ))}
        </ul>
      )}
      <p className="wb-meta">
        Same engine as the command line: drift engine {report.drift.engineVersion}, {report.drift.scanned} {report.drift.scanned === 1 ? "file" : "files"} checked.
      </p>
      {sandbox?.kind === "not_safe" ? (
        <>
          <h4>Why it was not rendered</h4>
          <ul className="wb-list">
            {sandbox.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </>
      ) : null}
      {sandbox?.kind === "result" && sandbox.axe && sandbox.properties ? (
        <>
          <h4>Sandbox checks</h4>
          <p>
            axe-core: {sandbox.axe.violations.length} violation {sandbox.axe.violations.length === 1 ? "type" : "types"}, {sandbox.axe.passes} rules
            passed, {sandbox.axe.incomplete} need a manual look. Properties: {sandbox.properties.runs} runs each over {sandbox.properties.checked} focusable{" "}
            {sandbox.properties.checked === 1 ? "element" : "elements"}, {sandbox.properties.failures.length} failed.
          </p>
          {sandbox.axe.violations.length > 0 ? (
            <ul className="wb-list">
              {sandbox.axe.violations.map((v) => (
                <li key={v.id}>
                  <code>{v.id}</code> ({v.impact}, {v.nodes} elements): {v.help}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {sandbox?.kind === "result" && sandbox.renderError ? <p>The preview could not render: {sandbox.renderError}</p> : null}
    </div>
  );
}
