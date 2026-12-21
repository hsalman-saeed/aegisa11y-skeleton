#!/usr/bin/env node
/**
 * Serves one production build with `vite preview` for the browser tests,
 * and keeps running until stopped. Used by playwright.config.ts when
 * `npx playwright test` is run directly.
 *
 *   node scripts/e2e/serve.mjs <civic|clinic|workbench|workbench-default>
 *
 * The workbench suite first builds a test copy into dist-e2e (served on its own port, with that origin in the sandbox policy) with the
 * advisor address set to a reserved .invalid host, which the tests answer
 * inside the browser. Needs `npm run build` first.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const E2E_ADVISOR_URL = "https://advisor.e2e.invalid";
export const SUITES = {
  civic: { dir: "apps/civic-intake-portal", port: 4174, outDir: "dist" },
  clinic: { dir: "apps/clinic-appointment-portal", port: 4176, outDir: "dist" },
  workbench: { dir: "tools/a11y-workbench", port: 4175, outDir: "dist-e2e", prepare: true },
  "workbench-default": { dir: "tools/a11y-workbench", port: 4173, outDir: "dist" },
};

const VITE = path.resolve("node_modules/vite/bin/vite.js");

/** Builds the Workbench test copy. Returns false on failure. */
export const prepareWorkbench = (cwd, outDir, port = SUITES.workbench.port) => {
  if (!existsSync(path.join(cwd, "public", "sandbox-runtime.js"))) {
    console.error("The sandbox runtime is missing. Run npm run build first.");
    return false;
  }
  rmSync(path.join(cwd, outDir), { recursive: true, force: true });
  const build = spawnSync(process.execPath, [VITE, "build", "--outDir", outDir, "--logLevel", "warn"], {
    cwd,
    stdio: "inherit",
    // The sandbox page's policy must name the origin this copy is served from.
    env: { ...process.env, VITE_ADVISOR_URL: E2E_ADVISOR_URL, WORKBENCH_ORIGIN: `http://localhost:${port}` },
  });
  return build.status === 0;
};

/** Starts `vite preview` for a suite and returns the child process. */
export const startPreview = (name, stdio = ["ignore", "ignore", "inherit"]) => {
  const suite = SUITES[name];
  // --bypass-lock: the Workbench needs two previews (test build and default build) of the same project.
  const args = [VITE, "preview", "--port", String(suite.port), "--strictPort", "--outDir", suite.outDir, "--bypass-lock"];
  return spawn(process.execPath, args, { cwd: path.resolve(suite.dir), stdio });
};

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const name = process.argv[2] ?? "";
  const suite = SUITES[name];
  if (!suite) {
    console.error(`Unknown suite "${name}". Choose from: ${Object.keys(SUITES).join(", ")}`);
    process.exit(2);
  }
  const cwd = path.resolve(suite.dir);
  if (suite.prepare && !prepareWorkbench(cwd, suite.outDir)) process.exit(1);
  if (!suite.prepare && !existsSync(path.join(cwd, suite.outDir, "index.html"))) {
    console.error(`${suite.dir}/${suite.outDir} is missing. Run npm run build first.`);
    process.exit(2);
  }
  const child = startPreview(name, "inherit");
  const stop = () => child.kill();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.on("exit", (code) => process.exit(code ?? 0));
}
