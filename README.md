# AegisA11y Skeleton

AegisA11y Skeleton is a free, open-source starting point for building accessible websites with React and TypeScript. It gives developers keyboard-friendly, high-contrast building blocks, and it checks every change automatically, including whether one app has drifted away from the shared blocks. An AI helper built on Amazon Nova Pro suggests fixes, but it never decides what passes. Only automated tests and a human reviewer can do that. Two different working portals, a civic service intake form and a clinic appointment form, are built from the same foundation to show how it works.

Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.

Every feature works without limits. Only live AI calls are capped to protect shared credits.

## Status

This repository is at its foundation stage. The workspace layout, shared constants, synthetic data, storage helpers and safety scans exist. The user interfaces, the drift checker, the developer Workbench and the advisor service are being built next.

## Repository layout

| Folder | What it is |
|-|-|
| `apps/civic-intake-portal` | Application 1: a civic service intake portal with a stepped report form and a public status board |
| `apps/clinic-appointment-portal` | Application 2: an administrative clinic appointment portal with a practitioner and time picker, access-needs choices and a printable visit card |
| `packages/a11y-core` | The shared accessible foundation used by both applications |
| `packages/drift-engine` | Deterministic checks that find accessibility regressions and drift between apps |
| `tools/a11y-workbench` | A developer tool, not a third application. It runs the checks in the browser and hosts the guarded AI fix advisor |
| `services/advisor-proxy` | The small server-side service that holds credentials and limits for the AI advisor |
| `scripts/scan` | Safety scans that run before any change is shared |
| `.kiro` | Kiro specs, steering files and hooks used to build and guard this project |

The `apps/` folder contains exactly two applications. Both are deterministic: they contain no runtime AI and send no data to any server. All data in them is made up.

## Getting started

Requirements: Node.js 24 (see `.nvmrc`) and npm 11 or later.

```bash
npm install
npm run check
```

`npm run check` runs the type check, the unit and property tests, and the safety scans, one after another.

## Built with

- Built with Kiro.
- The AI advisor uses Amazon Nova Pro on Amazon Bedrock.

## Licence

MIT. See [LICENSE](LICENSE).

This project is not legal advice and does not certify accessibility conformance.
