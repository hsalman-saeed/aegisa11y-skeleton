/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

/**
 * Real-browser end-to-end tests against the production builds, served by
 * `vite preview`. Chromium only. One worker and no parallelism, because
 * the developer machine has two cores and little memory.
 *
 * Two ways to run (after `npm run build`):
 *  - `npm run test:e2e`: scripts/e2e/run.mjs starts one preview server at
 *    a time and runs the matching project against it (lowest memory).
 *  - `npx playwright test`: this config starts the four preview servers
 *    itself and runs every project, still with one worker.
 */
export const PORTS = { civic: 4174, clinic: 4176, workbench: 4175, workbenchDefault: 4173 } as const;

const suite = process.env["E2E_SUITE"];
const managedByRunner = suite !== undefined;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: `test-results/${suite ?? "all"}`,
  reporter: [["list"], ["json", { outputFile: `e2e-metrics/results-${suite ?? "all"}.json` }]],
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    locale: "en-GB",
    timezoneId: "Europe/London",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "civic", testMatch: "civic.spec.ts", use: { baseURL: `http://localhost:${PORTS.civic}` } },
    { name: "clinic", testMatch: "clinic.spec.ts", use: { baseURL: `http://localhost:${PORTS.clinic}` } },
    { name: "workbench", testMatch: ["workbench.spec.ts", "assistant.spec.ts", "caller.spec.ts"], use: { baseURL: `http://localhost:${PORTS.workbench}` } },
    { name: "workbench-default", testMatch: "workbench-default.spec.ts", use: { baseURL: `http://localhost:${PORTS.workbenchDefault}` } },
  ],
  ...(managedByRunner
    ? {}
    : {
        webServer: (
          [
            ["civic", PORTS.civic],
            ["clinic", PORTS.clinic],
            ["workbench", PORTS.workbench],
            ["workbench-default", PORTS.workbenchDefault],
          ] as const
        ).map(([name, port]) => ({
          command: `node scripts/e2e/serve.mjs ${name}`,
          url: `http://localhost:${port}/`,
          reuseExistingServer: false,
          timeout: 120_000,
          stdout: "ignore" as const,
          stderr: "pipe" as const,
        })),
      }),
});
