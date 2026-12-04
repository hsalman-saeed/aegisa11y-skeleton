# Drift checks: requirements

## User stories

1. As a developer, I want every save checked for accessibility drift, so that regressions are caught as I work.
2. As a developer, I want a standalone command I can reuse in any project built on the foundation.
3. As a judge, I want the same checks to run in the browser with no install.

## Acceptance criteria

- WHEN an app uses a raw input, select, textarea, button or dialog instead of a shared component THEN a blocking finding SHALL be reported.
- WHEN an app contains a copy of a shared component THEN a blocking finding SHALL be reported.
- WHEN an app uses a colour literal, removes a focus style inline, or imports a shared package's internal files THEN a blocking finding SHALL be reported.
- WHEN a shared field is used without a label THEN a blocking finding SHALL be reported.
- WHEN a portal imports an HTTP client or calls the network THEN a blocking finding SHALL be reported.
- WHEN a file cannot be parsed THEN it SHALL be reported as a finding, never skipped.
- WHEN the same input is checked twice, or by the command line and the browser THEN the findings SHALL be identical.
- Every regression fixture SHALL produce exactly its expected findings, and the clean fixture none.
- Allowlist entries SHALL need a written reason.
