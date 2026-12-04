---
inclusion: fileMatch
fileMatchPattern: "tools/**"
---

# Workbench rules

The Workbench is a developer tool, not an application. Its header says so.

- The three drift presets and the prompt-injection preset use the regression fixtures in `packages/drift-engine/fixtures`.
- Drift findings come from the same shared engine as the command line. Results must be identical.
- Snippets and AI drafts render only inside the sandbox frame, and only after the render-safety check passes. The frame has scripts but no same-origin access and no network access. Only `src/sandbox/frame-runtime.ts` may run snippet code.
- Screenshot capture covers the sandbox preview only, never a portal page.
- Every AI draft starts unverified. "Accept" is enabled only when all deterministic checks pass and the draft contains no canary marker, outside address or script construct.
- Show advisor availability honestly, using the nine approved reason messages. Label simulated outages and recorded examples.
- Route navigation uses a navigation landmark with links and the current page marked. Use tabs only for panels inside one page.
- The decorative ghost guide appears only here and in the audit drawer, is hidden from assistive technology, and does not animate when reduced motion is on.
