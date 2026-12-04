# Drift checks: design

- One pure engine: `analyze(inputs) -> report`. No file system access inside the engine; the command line reads files, the browser passes a snippet.
- Parser: a JavaScript TypeScript/JSX parser that runs in Node and in browsers, so all runners share one engine.
- Rule names are descriptive slugs: `raw-form-control`, `copied-core-component`, `color-literal`, `inline-focus-override`, `core-deep-import`, `missing-label-prop`, `missing-page-title`, `portal-model-call`, `parse-error`.
- Near-copy detection compares normalized component structure with a similarity threshold of 0.85.
- Findings are sorted by path, line, column and rule so output is deterministic.
- Report format: `{ engineVersion, generatedAt, scanned, findings[] }` with rule, severity, app, relative path, line, column, message, optional WCAG reference and guidance key.
- A render-safety check (shared with the Workbench sandbox) decides whether a snippet may ever be rendered.
- Regression fixtures live in `fixtures/`: three drift presets, a prompt-injection snippet with a harmless canary marker, and a clean reference.
