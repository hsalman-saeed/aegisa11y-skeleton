# AegisA11y Skeleton

AegisA11y Skeleton is a free, MIT-licensed React and TypeScript foundation for building accessible public web portals, and for keeping them accessible as more apps are built from the same foundation.

Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.

Every feature works without limits. Only live AI calls are capped to protect shared credits.

## The 30-second version

Small teams often copy a form or a button into a new app, and the copy quietly loses its label, its focus ring or its colour contrast. This project gives you three things:

1. A shared accessible foundation (`packages/a11y-core`): labelled fields, error summaries, buttons, dialogs, tabs, a page shell with a skip link and landmarks, and three tested colour themes.
2. Drift checks (`packages/drift-engine`) that read your code and flag accessibility regressions and copied components. The same checks run on the command line, in Kiro hooks and in the browser, with identical results.
3. A guarded AI fix advisor. Amazon Nova Pro drafts a fix, but it never decides what passes. Five layers stand between the model and your code, and only deterministic checks and a human can accept a change.

Two different portals are built from the foundation to show that it works for more than one kind of app.

## What is in the repository

| Folder | What it is |
|-|-|
| `apps/civic-intake-portal` | Application 1: a civic service intake portal. A four-step report form, a confirmation with a demo tracking ID and a filterable public status board |
| `apps/clinic-appointment-portal` | Application 2: an administrative clinic booking portal. Clinic and appointment type, a keyboard-operable time grid, contact details, optional access needs, a printable visit card, reschedule and cancel |
| `packages/a11y-core` | The shared accessible foundation. Applications import only from its public entry |
| `packages/drift-engine` | Deterministic drift checks, the `aegis-drift` command line and the regression fixtures |
| `tools/a11y-workbench` | A developer tool, not a third application. It runs the drift checks in the browser, renders snippets in an isolated sandbox and hosts the guarded AI advisor |
| `services/advisor-proxy` | The server-side proxy for the AI advisor. It holds credentials and enforces every limit |
| `scripts/` | Safety scans, the bundle check, the Kiro manifest generator and the browser test runner |
| `e2e/` | Real-browser tests with Playwright |
| `docs/` | Architecture, deployment and Kiro usage notes |
| `.kiro/` | The Kiro specs, steering files and hooks used to build and guard this project |

The `apps/` folder holds exactly two applications. Both are deterministic: they contain no runtime AI, send no data to any server and store everything in the visitor's own browser. The Workbench and the proxy are tools around them.

## Architecture at a glance

```text
 apps/civic-intake-portal ─┐                       ┌─ aegis-drift (command line)
 apps/clinic-...-portal ───┼── @aegis/a11y-core    ├─ Kiro hooks (read-only)
                           │                       └─ Workbench (browser)
                           └── checked by ─── @aegis/drift-engine

 Workbench ──(only this)──► advisor proxy (Cloudflare Worker) ──► Amazon Bedrock, Nova Pro
    │                           guardrail, model lock, limits,      with a Bedrock Guardrail
    │                           strict reply schema
    └── sandbox frame: scripts only, no same-origin access, no network
```

The five advisor layers:

| Layer | Where | What it does |
|-|-|-|
| 1. Bedrock Guardrail | Proxy | Every model call carries the configured guardrail. No guardrail configured means no call at all |
| 2. Server proxy | Proxy | Only Nova Pro in us-east-1 (or its US cross-region profile). Output token cap, per-visitor and shared daily limits, a 30-second timeout and idempotency, all on the server. Inputs are size-checked and screened for secrets |
| 3. Isolation and schema | Proxy | Untrusted code goes inside escaped delimiter blocks. The reply must be one JSON object that passes a strict schema and whose edits apply to the submitted code |
| 4. Deterministic veto | Workbench | Every draft starts unverified. It is applied to a copy and run through the drift checks, the render-safety check and, in the sandbox, axe-core and property checks. Any canary marker, outside address or script blocks Accept |
| 5. Human decision | Workbench | Accept, Modify (forces a full re-check) or Reject. Each decision is written to a local audit log you can download |

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quickstart for judges and reviewers

Live addresses (pending deployment):

| Surface | Address |
|-|-|
| Civic portal | pending deployment |
| Clinic portal | pending deployment |
| Workbench (developer tool) | pending deployment |
| Advisor proxy | pending deployment |

Suggested walk-through:

1. Open the civic portal and start a report. Press Continue with nothing filled in to see the error summary take focus.
2. Turn on "Developer view" in the footer. The audit drawer loads only now, and "Run automated checks" runs axe-core on the page.
3. Open the Workbench and press "Raw input without a label". The finding appears in a second or two, from the same engine as the command line.
4. Press "Simulate prompt injection attack". The snippet is never rendered, because it fails the render-safety check.
5. Turn on "Simulate Bedrock offline" and ask the advisor. The outage is labelled as simulated, and every check still works.
6. Press "Replay the recorded red-team example". This is a recorded example, not a live AI call. Step 4 of the guardrail stepper blocks it and Accept stays off.

## Local setup

Requirements: Node.js 24 (see `.nvmrc`) and npm 11.

```bash
npm install
npm run check          # type check, unit and property tests, safety scans
npm run drift          # drift checks over apps/
npm run build          # both portals and the Workbench
npx playwright install chromium
npm run test:e2e       # real-browser tests, one preview server at a time
```

Other commands:

| Command | What it does |
|-|-|
| `npm run typecheck` | Strict TypeScript over every workspace |
| `npm run test:unit` | Vitest unit, property and rendered-state tests, one file at a time |
| `npm run scan` | Seven safety scans over public files |
| `node scripts/scan/portal-bundles.mjs` | Proves the built portals contain no Workbench, proxy, parser or sandbox code |
| `npm run manifest` | Regenerates the Workbench's list of real `.kiro` files |
| `npx aegis-drift apps --format json` | Drift report as JSON |

The tests run one file and one browser at a time, so they fit on a small machine.

## Disclosures

- Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed. The Workbench includes an 18-item manual checklist for keyboard, screen reader, zoom and motion.
- Every feature works without limits. Only live AI calls are capped to protect shared credits.
- All data is made up. Please do not enter real personal information into the demos.
- The clinic portal is an administrative booking demo. It does not give medical advice and does not ask about symptoms.
- This project is not legal advice and does not certify accessibility conformance. WCAG 2.2 Level AA is a design target.
- The AI advisor drafts fixes. It never decides what passes. Automated checks and you do. Simulated outages and recorded examples are always labelled.

## Built with

- Built with Kiro. See [docs/KIRO_USAGE.md](docs/KIRO_USAGE.md) and the "How Kiro built this" page in the Workbench.
- The AI advisor uses Amazon Nova Pro on Amazon Bedrock.

## Companion

`aegisa11y-crew-auditor` (separate repository, link pending publication) is a read-only Kiro crew with no dependencies. It gives any React or TypeScript project a first accessibility and drift triage, as a Markdown and JSON report for a person to review.

## Licence

MIT. See [LICENSE](LICENSE).

Main third-party dependencies and their licences:

| Package | Licence | Used in |
|-|-|-|
| react, react-dom | MIT | portals, Workbench |
| @radix-ui/react-dialog, @radix-ui/react-tabs | MIT | foundation |
| axe-core | MPL-2.0, used unmodified | developer view and Workbench sandbox only |
| @babel/parser | MIT | drift engine |
| sucrase | MIT | Workbench sandbox |
| html-to-image | MIT | Workbench sandbox |
| fast-check | MIT | tests and Workbench sandbox |
| aws4fetch | MIT | advisor proxy |
| zod | MIT | advisor proxy and tests |
| @cloudflare/workers-types | MIT or Apache-2.0 | advisor proxy types |
| vite, vitest, typescript | MIT, MIT, Apache-2.0 | build and tests |
| @playwright/test | Apache-2.0 | browser tests |

Security reporting and design principles are in [SECURITY.md](SECURITY.md).
