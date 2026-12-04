---
inclusion: always
---

# Product

AegisA11y Skeleton is a free, MIT-licensed React and TypeScript foundation that helps solo developers and small teams build public web portals that meet WCAG 2.2 AA, and keep meeting it as more apps are built from the same foundation.

## What it contains

- A shared accessible foundation (`packages/a11y-core`).
- Exactly two applications in `apps/`: a civic service intake portal and an administrative clinic appointment portal. They must stay genuinely different in their screens, flows, state and look.
- Deterministic drift checks (`packages/drift-engine`) that run from the command line, from Kiro hooks and in the browser.
- A developer Workbench (`tools/a11y-workbench`). It is a developer tool, never described as an app.
- A server-side advisor proxy (`services/advisor-proxy`) for a guarded AI fix advisor.

## Non-negotiable rules

- The two portals never contain runtime AI and never send data to a server.
- The AI advisor only drafts fixes. Deterministic checks and a human decide what is accepted.
- The clinic portal is administrative only. It never asks about health and never gives advice.
- All data is made up. No real personal information anywhere.
- Never claim legal compliance or full conformance. Always state: "Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed."
- Simulated or recorded AI runs are always labelled as such.
