# How Kiro was used

Built with Kiro. This page describes how Kiro specs, steering, hooks and agent runs were used to build and guard AegisA11y Skeleton. Every file named here is in the `.kiro/` folder of this repository, and the Workbench's "How Kiro built this" page lists the same files from a manifest generated from disk (`npm run manifest`).

## Specs

There is one spec per workspace, each with `requirements.md`, `design.md` and `tasks.md`:

| Spec | Covers |
|-|-|
| `.kiro/specs/a11y-core` | shared foundation, themes, components |
| `.kiro/specs/civic-intake-portal` | civic report form and status board |
| `.kiro/specs/clinic-appointment-portal` | administrative booking, holds, reschedule and cancel |
| `.kiro/specs/drift-engine` | drift rules, render safety, command line, hooks |
| `.kiro/specs/a11y-workbench` | Workbench, sandbox, capture, guardrail stepper |
| `.kiro/specs/advisor-proxy` | proxy, limits, guardrail and model lock |

Requirements are written as WHEN and THEN acceptance criteria. Tasks were ticked only when the code and its tests existed. One task is still open on purpose: the live model call, which waits for the project owner to authorize cloud use.

## Steering

| File | Inclusion | What it enforces |
|-|-|-|
| `.kiro/steering/product.md` | always | what the product is, the disclosure sentences, no claims of compliance |
| `.kiro/steering/structure.md` | always | exactly two apps, import boundaries, no private identifiers in public files |
| `.kiro/steering/tech.md` | always | Node 24, npm workspaces, allowed licences, one heavy command at a time, copy and limits from one source |
| `.kiro/steering/accessibility.md` | always | labels, error summaries, contrast, focus ring, landmarks, target size, motion |
| `.kiro/steering/portals.md` | file match `apps/**` | no runtime AI or network in portals, demo data, clinic stays administrative |
| `.kiro/steering/workbench.md` | file match `tools/**` | sandbox rules, unverified drafts, honest availability states |
| `.kiro/steering/proxy.md` | file match `services/**` | secrets only on the host, fail-closed guardrail, server-side limits, safe errors |

File-matched steering keeps context small: the proxy rules load only while proxy files are being edited.

## Hooks

Both hooks use the v1 JSON format and are read-only. They run checks and never edit, commit or push.

| File | Trigger | Runs |
|-|-|-|
| `.kiro/hooks/drift-on-save.json` | after an agent saves a `.ts`, `.tsx` or `.css` file in `apps/` or `packages/` | `npm run drift` |
| `.kiro/hooks/verify-scans.json` | when the agent finishes a turn | `npm run drift && npm run scan` |

## Property-based testing

fast-check property tests cover the parts where examples are not enough: the civic report and clinic booking state machines, the routing table, demo ID generation, storage envelopes, contrast over the real token pairs, drift analysis determinism, delimiter escaping in the advisor prompt and the canary veto. The Workbench lists every property test file from the generated manifest.

## Catch Log

The Workbench's Kiro page has a Catch Log of real problems caught while building, each linked to the commit that contains the fix. Entries live in `tools/a11y-workbench/src/kiro/catch-log.json`, and a unit test checks that every linked commit exists in this repository. No entry is added without a real commit.

| What was caught | How |
|-|-|
| Checklist hint ids collided with radio ids | rendered-state tests written for the Workbench spec's accessibility task |
| A visit card link below the 24 by 24 pixel target size | browser tests running axe-core, against the accessibility steering rule |
| axe-core in the sandbox trying to fetch a stylesheet | browser logs, against the Workbench steering rule that the sandbox has no network |
| A capture cancelling a running render | agent self-review against the Workbench design |

## Limits of this approach

Steering, hooks and tests reduce drift, but they cannot replace people. Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed. The Workbench's manual checklist lists the keyboard, screen reader, zoom and motion checks a person should run.
