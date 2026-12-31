# AegisA11y Skeleton

AegisA11y Skeleton is a free, MIT-licensed React and TypeScript foundation for building accessible public web portals, and for keeping them accessible as more apps are built from the same foundation.

Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.

Every feature works without limits. Only live AI calls are capped to protect shared credits.

## The problem it solves

Small teams often build a second app by copying parts of the first. The copy looks the same, but somewhere a label disappears, a focus ring is removed or a grey colour literal slips in. Nobody notices until a keyboard or screen reader user gets stuck.

AegisA11y Skeleton prevents that drift instead of patching it later:

1. **A shared accessible foundation** (`packages/a11y-core`): labelled fields, error summaries that take focus, buttons, dialogs, tabs, a page shell with a skip link and landmarks, a live announcer and three colour themes with exactly computed contrast.
2. **Deterministic drift checks** (`packages/drift-engine`) that read your code's syntax tree and flag raw form controls, copied components, colour literals, removed focus outlines and deep imports. The same engine runs on the command line, in any CI pipeline and in the browser, with identical results.
3. **A guarded AI fix advisor.** Amazon Nova Pro drafts a fix, but it never decides what passes. Five layers stand between the model and your code, and only deterministic checks and a human can accept a change.

Two very different portals are built from the foundation to prove it works for more than one kind of app.

## Live demo

| Surface | What to try |
|-|-|
| Civic service intake portal | A four-step report form with a focused error summary, an urgent-hazard notice, a demo tracking ID and a filterable status board that becomes a card list on small screens |
| Clinic appointment portal | An administrative booking flow with a keyboard-operable time grid, ten-minute slot holds, optional access needs, a printable visit card, reschedule and cancel |
| Developer Workbench | Drift presets, an isolated sandbox preview with one-click capture, the five-layer guarded advisor, a prompt-injection test, an outage simulator and the architecture and verification page |

Live addresses:

| Surface | Address |
|-|-|
| Civic portal | https://aegisa11y-civic.pages.dev |
| Clinic portal | https://aegisa11y-clinic.pages.dev |
| Workbench with the browser assistant (developer tool) | https://aegisa11y-agentic-workbench.pages.dev |
| Demo partner site (cross-site agent demo) | https://aegisa11y-agentic-caller.pages.dev |
| Advisor proxy capability check | https://aegisa11y-agentic-advisor.idsalman-hm.workers.dev/v1/capability |
| Earlier Workbench build, without the browser assistant | https://aegisa11y-workbench.pages.dev |

The Workbench, the guarded advisor and both portals work without any key. The browser assistant on the Workbench and the demo partner site run on the visitor's own OpenRouter key, added in their **AI model settings**.

Suggested walk-through:

1. Open the civic portal and start a report. Press Continue with nothing filled in to see the error summary take focus.
2. Turn on "Developer view" in the footer. The audit drawer loads only now, and "Run automated checks" runs axe-core on the page.
3. Open the Workbench and press "Raw input without a label". The finding appears in a second or two, from the same engine as the command line.
4. Press "Simulate prompt injection attack". The snippet is never rendered, because it fails the render-safety check.
5. Turn on "Simulate Bedrock offline" and ask the advisor. The outage is labelled as simulated, and every check still works.
6. Press "Replay the recorded red-team example". This is a recorded example, not a live AI call. Step 4 of the guardrail stepper blocks it and Accept stays off.
7. Open "Architecture" to see the workspaces, every test suite, the drift rules, the safety scans and the verified catch log.

## Monorepo architecture

| Folder | What it is |
|-|-|
| `apps/civic-intake-portal` | Application 1: civic service intake portal |
| `apps/clinic-appointment-portal` | Application 2: administrative clinic booking portal |
| `packages/a11y-core` | The shared accessible foundation. Applications import only from its public entry |
| `packages/drift-engine` | Deterministic drift checks, the `aegis-drift` command line and the regression fixtures |
| `tools/a11y-workbench` | A developer tool, not a third application. Browser drift checks, the sandbox and the guarded AI advisor |
| `services/advisor-proxy` | The server-side proxy for the AI advisor. It holds credentials and enforces every limit |
| `demos/agentic-caller` | A made-up demo partner site, not an application. Its assistant asks the Workbench's shared HTML snippet check to audit a component |
| `scripts/` | Safety scans, the bundle check, the architecture manifest generator and the browser test runner |
| `e2e/` | Real-browser tests with Playwright |
| `docs/` | Architecture and deployment guides |

The `apps/` folder holds exactly two applications. Both are deterministic: they contain no runtime AI, send no data to any server and store everything in the visitor's own browser.

```text
 apps/civic-intake-portal ─┐                       ┌─ aegis-drift (command line, CI)
 apps/clinic-...-portal ───┼── @aegis/a11y-core    │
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

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Deployment and rollback are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Technology

| Area | Stack |
|-|-|
| UI | React 19, TypeScript in strict mode, Radix UI dialog and tabs |
| Drift engine | `@babel/parser` syntax-tree analysis |
| Sandbox | Sucrase, axe-core, fast-check and html-to-image in an opaque-origin frame |
| Build and tests | Vite, Vitest, fast-check, Playwright (Chromium) |
| Hosting | Cloudflare Pages, Workers and Durable Objects |
| AI | Amazon Bedrock, Amazon Nova Pro and Bedrock Guardrails, signed with `aws4fetch` |

## Verification

| Gate | Result on the current tree |
|-|-|
| Unit, property and rendered-state tests | 402 tests in 36 files, all passing |
| Real-browser tests (Playwright, Chromium) | 36 tests in 4 suites, all passing |
| axe-core checks in the browser tests | every checked portal page, chat state and partner-site state, 0 violations |
| Drift check over `apps/` | 44 files, 0 blocking, 0 advisory findings |
| Repository safety scans | 9 of 9 passing |
| Vendored agent runtime | 39 of 39 files match their pinned SHA-256 |
| Portal bundle check | no Workbench, proxy, parser or sandbox code in either portal |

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

| Command | What it does |
|-|-|
| `npm run typecheck` | Strict TypeScript over every workspace |
| `npm test` | Vitest unit, property and rendered-state tests, one file at a time |
| `npm run scan` | Nine safety scans over public files |
| `npx playwright test` | All browser tests, with the four preview servers started by Playwright |
| `node scripts/scan/portal-bundles.mjs` | Proves the built portals contain no Workbench, proxy, parser or sandbox code |
| `npm run manifest` | Regenerates the Workbench's architecture and verification manifest |
| `npx aegis-drift apps --format json` | Drift report as JSON |

## Disclosures

- Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed. The Workbench includes an 18-item manual checklist for keyboard, screen reader, zoom and motion.
- Every feature works without limits. Only live AI calls are capped to protect shared credits.
- All data is made up. Please do not enter real personal information into the demos.
- The clinic portal is an administrative booking demo. It does not give medical advice and does not ask about symptoms.
- This project is not legal advice and does not certify accessibility conformance. WCAG 2.2 Level AA is a design target.
- The AI advisor drafts fixes. It never decides what passes. Automated checks and you do. Simulated outages and recorded examples are always labelled.
- The AI advisor uses Amazon Nova Pro on Amazon Bedrock.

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
