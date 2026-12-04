---
inclusion: always
---

# Structure

```text
apps/civic-intake-portal         application 1
apps/clinic-appointment-portal   application 2
packages/a11y-core               shared accessible foundation (public entry: src/index.ts)
packages/drift-engine            deterministic drift checks and regression fixtures
tools/a11y-workbench             developer tool (not an application)
services/advisor-proxy           server-side advisor proxy
scripts/scan                     safety scans (npm run scan)
.kiro                            specs, steering and hooks
```

Rules:

- `apps/` holds exactly two folders. Never add a third.
- Applications import only from `@aegis/a11y-core`, never from its internal files and never from the drift engine, the Workbench or test libraries.
- Applications never copy a shared component. Extend the shared one instead.
- Developer-only code in a portal (audit drawer, Kiro card) loads only when the developer view is switched on.
- `docs/local-only/` is private and git-ignored. Never reference its contents in public files.
- Public files, test names and specs never contain internal planning identifiers. Use descriptive names.
