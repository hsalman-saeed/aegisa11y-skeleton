# Developer Workbench: design

- Dark Workbench theme; header "AegisA11y Workbench, a developer tool"; route navigation in a navigation landmark with the current page marked.
- Three columns at wide widths: "Try it" (presets, editors), "Results" (sandbox preview, findings, advisor, draft, change view, decision), "Guardrails" (stepper, outage simulator, ghost guide, audit log download).
- Sandbox: a separate page loaded in a frame with scripts allowed but no same-origin access. Its content security policy blocks all network connections. Only `src/sandbox/frame-runtime.ts` runs snippet code. Results return by message passing; the parent accepts messages only from its own frame. Renders time out after five seconds.
- Screenshot capture runs inside the sandbox and sends the image back by message.
- Advisor calls go to the advisor proxy only.
