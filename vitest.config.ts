import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * Unit, property and rendered-state tests. Files that render React set
 * `// @vitest-environment jsdom` in their first line; everything else runs
 * in Node. Tests run one file at a time to respect the small dev machine.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "packages/*/fixtures/**/*.test.ts",
      "apps/*/src/**/*.test.{ts,tsx}",
      "tools/*/src/**/*.test.{ts,tsx}",
      "services/*/src/**/*.test.ts",
      "scripts/**/*.test.mjs",
    ],
    environment: "node",
    pool: "forks",
    maxWorkers: 1,
    testTimeout: 20_000,
  },
});
