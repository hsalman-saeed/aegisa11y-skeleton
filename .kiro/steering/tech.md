---
inclusion: always
---

# Technology

- Node.js 24 (`.nvmrc`), npm 11 workspaces, one committed lockfile. Do not add pnpm or yarn.
- TypeScript in strict mode. Shared compiler settings live in `tsconfig.base.json`.
- Tests: Vitest for unit tests, `fast-check` for property-based tests, Zod for schema validation in tests and in the advisor proxy.
- Later stages add React, Vite, Radix UI, `axe-core`, a TypeScript parser for the drift checks and a browser-side transform for the sandbox. Add each dependency only in the stage that needs it, and record its licence.
- Allowed dependency licences: MIT, ISC, BSD, Apache-2.0, and MPL-2.0 for unmodified `axe-core`. Ask before adding anything else.
- The developer machine has limited memory and two CPU cores. Run one heavy command at a time: install, build, test suite, dev server or browser tests, never two together.
- Long Windows paths are off. Keep folder and file names short.
- Copy-bound numbers (character limits, image size, draft expiry, hold time) come from `packages/a11y-core/src/constants/limits.ts`. Never repeat the numbers in copy.
- Approved user-facing sentences come from `packages/a11y-core/src/constants/copy.ts`.
