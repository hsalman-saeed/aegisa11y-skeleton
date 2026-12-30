#!/usr/bin/env node
/**
 * Serves one production build with `vite preview` for the browser tests,
 * and keeps running until stopped. Used by playwright.config.ts when
 * `npx playwright test` is run directly.
 *
 *   node scripts/e2e/serve.mjs <civic|clinic|workbench|workbench-default>
 *
 * Both Workbench suites first build their own test copy, with the origin
 * they are served from in the sandbox policy (`npm run build` writes the
 * deployed origin there instead). The workbench copy (dist-e2e) also sets
 * the advisor address to a reserved .invalid host, which the tests answer
 * inside the browser. The workbench-default copy (dist-e2e-default) has no
 * advisor address, like a plain `npm run build`. Needs `npm run build` first.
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
  workbench: { dir: "tools/a11y-workbench", port: 4175, outDir: "dist-e2e", prepare: true, advisorUrl: E2E_ADVISOR_URL },
  "workbench-default": { dir: "tools/a11y-workbench", port: 4173, outDir: "dist-e2e-default", prepare: true, advisorUrl: null },
};
const VITE = path.resolve("node_modules/vite/bin/vite.js");

/** Builds a Workbench test copy for one suite. Returns false on failure. */
export const prepareWorkbench = (cwd, outDir, port = SUITES.workbench.port, advisorUrl = E2E_ADVISOR_URL) => {
  if (!existsSync(path.join(cwd, "public", "sandbox-runtime.js"))) {
    console.error("The sandbox runtime is missing. Run npm run build first.");
    return false;
  }
  rmSync(path.join(cwd, outDir), { recursive: true, force: true });
  const env = { ...process.env, WORKBENCH_PUBLIC_ORIGIN: `http://localhost:${port}` };
  delete env.WORKBENCH_ORIGIN;
  if (advisorUrl) env.VITE_ADVISOR_URL = advisorUrl;
  else delete env.VITE_ADVISOR_URL;
  const build = spawnSync(process.execPath, [VITE, "build", "--outDir", outDir, "--logLevel", "warn"], { cwd, stdio: "inherit", env });
  return build.status === 0;
};

/** Builds the test copy a suite needs, if it needs one. */
export const prepareSuite = (name) => {
  const suite = SUITES[name];
  return prepareWorkbench(path.resolve(suite.dir), suite.outDir, suite.port, suite.advisorUrl);
};

/** Starts `vite preview` for a suite and returns the child process. */
export const startPreview = (name, stdio = ["ignore", "ignore", "inherit"]) => {
  const suite = SUITES[name];
  // --bypass-lock: the Workbench needs two previews (two test builds) of the same project.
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
  if (suite.prepare && !prepareSuite(name)) process.exit(1);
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
