# Architecture

This page describes how AegisA11y Skeleton is put together and which boundaries keep it safe. Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.

## Workspaces

| Workspace | Role | May import |
|-|-|-|
| `packages/a11y-core` | Shared accessible foundation: constants, approved copy, demo IDs, versioned local storage, themes, fields, error summary, buttons, dialog, tabs, page shell, router, live announcer, motion settings, developer drawer | React, Radix, axe-core (lazily, developer view only) |
| `packages/drift-engine` | Pure drift analysis and render-safety check, the `aegis-drift` command line, regression fixtures | `@babel/parser`, the foundation's constants |
| `apps/civic-intake-portal` | Civic report form and status board | `@aegis/a11y-core` only |
| `apps/clinic-appointment-portal` | Administrative clinic booking | `@aegis/a11y-core` only |
| `tools/a11y-workbench` | Developer tool: browser drift checks, sandbox, advisor client | foundation, drift engine, the proxy's pure contract modules |
| `services/advisor-proxy` | Cloudflare Worker for the AI advisor | `aws4fetch`, `zod`, the foundation's limits |

The two portals never import the drift engine, the Workbench, the proxy or any test library. `scripts/scan/portal-bundles.mjs` reads the build output and fails if any of them appear in a portal bundle, or if axe-core or the developer layer loads on first visit.

## Portals

- Both are static Vite builds. They make no requests beyond their own files and keep drafts, records and preferences only in the visitor's browser, inside a versioned envelope with expiry for drafts.
- Every page has a skip link as the first focus stop, landmarks, a unique title and the demo-data banner. The clinic portal also shows the non-diagnostic notice on every page.
- The developer view is off by default. When switched on, the audit drawer is loaded with a dynamic import; when off, no developer element exists in the page.
- The civic and clinic portals have different screens, flows, state machines and themes, so the foundation is proven on two kinds of app.

## Drift engine

`analyze(inputs, options)` is pure: no file system, clock or network. The command line, CI pipelines and the Workbench call the same function with the same inputs, so the report is identical everywhere. Rules include raw form controls, copied core components, colour literals, inline focus overrides, deep imports into the foundation, missing labels and page titles, and network clients in portals.

`checkRenderSafety(code)` decides on the syntax tree, before anything runs, whether a snippet may be rendered. It allows a small set of JSX, literals and calls, and refuses network APIs, storage, parent-window access, dynamic code, raw HTML, event handlers with function bodies, dangerous elements and any web or script address.

## Workbench and sandbox

- Snippets and AI drafts render only inside `public/sandbox.html`, loaded in an `<iframe sandbox="allow-scripts">` without `allow-same-origin`. The frame has an opaque origin, so it cannot read the Workbench page, its cookies or its storage.
- The frame's content security policy is `default-src 'none'` with `connect-src`, `frame-src`, `form-action` and `base-uri` all set to `'none'`. Scripts and styles load only from the Workbench origin, set at build time.
- Code is posted to the frame only after the render-safety check passes. The parent accepts replies only from its own frame and for the current run, and queues requests one at a time. A render that takes longer than five seconds destroys and recreates the frame.
- `src/sandbox/frame-runtime.ts` is the only file in the repository allowed to run snippet code. It transforms TSX with Sucrase, renders it, then runs axe-core and fast-check property checks (50 runs each).
- Screenshot capture runs inside the frame with html-to-image and covers only the preview. The image is shrunk until it fits the size limit, then checked by the parent for type, file signature and size.

## Guarded AI advisor

```text
Workbench ── POST /v1/advise ──► Worker
                                   1. request shape, sizes, image signature, secret patterns
                                   2. outage simulator: answer "simulated unavailable", no call, no count
                                   3. configuration: guardrail present, approved model and region
                                   4. limiter: per visitor per minute and per day, shared daily cap, idempotency
                                   5. prompt: untrusted text escaped and wrapped in delimiter blocks
                                   6. Bedrock Converse with the guardrail and an output token cap, 30-second timeout
                                   7. reply: exactly one JSON object, strict schema, edits must apply
          ◄── { layers 1..3, candidate: UNVERIFIED } or a safe failure with one of nine reasons
Workbench: Layer 4 deterministic veto, then Layer 5 human decision and audit event
```

The nine reasons are `not_configured`, `unavailable`, `rate_limited`, `daily_cap_reached`, `timeout`, `guardrail_blocked`, `validation_failed`, `input_rejected` and `simulated_unavailable`. Every failure has the same safe shape and never contains provider messages, account details or resource names. Logs hold only the reason, per-layer outcomes, status, duration and a random request ID.

The limiter sits behind one interface with three backends: a Durable Object (atomic, primary), Workers KV (fallback, with the shared cap counted per UTC hour because KV counters are eventually consistent) and an in-memory version for tests.

## Architecture page

The Workbench's Architecture page reads a manifest generated from the real repository files (`npm run manifest`): the six workspaces, every unit, property, rendered-state and browser test file, the drift rules and the safety scans. It also shows the verified engineering catch log: real defects caught by the verification gates, each linked to its fixing commit, with a unit test that checks every linked commit exists.

## Tests

| Layer | Tool | What it covers |
|-|-|-|
| Unit and property | Vitest, fast-check | foundation, state machines, drift rules, render safety, proxy layers, Workbench checks |
| Rendered states | Vitest with jsdom and axe-core | every core screen state of both portals and the Workbench |
| Real browser | Playwright, Chromium | full flows, sandbox isolation, real capture, timing, no requests to other origins |
| Safety scans | Node scripts | credentials, private identifiers, ignore rules, claims, clinical terms, endorsement wording, dynamic code, generic branding |
