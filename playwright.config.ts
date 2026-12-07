/// <reference types="node" />
import { defineConfig, devices } from "@playwright/test";

/**
 * Real-browser end-to-end tests against the production builds, served by
 * `vite preview`. Chromium only. One worker and no parallelism, because
 * the developer machine has two cores and little memory.
 *
 * Run with `npm run test:e2e`: scripts/e2e/run.mjs starts one preview
 * server at a time and runs the matching project against it.
 */
export const PORTS = { civic: 4174, clinic: 4176, workbench: 4173 } as const;

const suite = process.env["E2E_SUITE"] ?? "all";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: `test-results/${suite}`,
  reporter: [["list"], ["json", { outputFile: `e2e-metrics/results-${suite}.json` }]],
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
    { name: "workbench", testMatch: "workbench.spec.ts", use: { baseURL: `http://localhost:${PORTS.workbench}` } },
    { name: "workbench-default", testMatch: "workbench-default.spec.ts", use: { baseURL: `http://localhost:${PORTS.workbench}` } },
  ],
});
