#!/usr/bin/env node
/**
 * Runs the real-browser tests one suite at a time: start one `vite preview`
 * server, run its Playwright project with one worker, stop the server,
 * then move on. Never two servers or two browsers at once.
 *
 * Needs `npm run build` first. The Workbench suite also builds a test copy
 * of the Workbench into dist-e2e with the advisor address set to a
 * reserved .invalid host. The tests answer that host inside the browser
 * with the real proxy code and a scripted model, so nothing leaves the
 * machine.
 *
 *   node scripts/e2e/run.mjs [civic] [clinic] [workbench] [workbench-default]
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import process from "node:process";

export const E2E_ADVISOR_URL = "https://advisor.e2e.invalid";

const VITE = path.resolve("node_modules/vite/bin/vite.js");
const PLAYWRIGHT = path.resolve("node_modules/@playwright/test/cli.js");

const SUITES = {
  civic: { dir: "apps/civic-intake-portal", port: 4174, outDir: "dist" },
  clinic: { dir: "apps/clinic-appointment-portal", port: 4176, outDir: "dist" },
  workbench: { dir: "tools/a11y-workbench", port: 4173, outDir: "dist-e2e", prepare: "e2e-build" },
  "workbench-default": { dir: "tools/a11y-workbench", port: 4173, outDir: "dist" },
};

const wanted = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const order = wanted.length > 0 ? wanted : Object.keys(SUITES);
for (const name of order) {
  if (!SUITES[name]) {
    console.error(`Unknown suite "${name}". Choose from: ${Object.keys(SUITES).join(", ")}`);
    process.exit(2);
  }
}

const waitFor = async (url, timeoutMs = 30_000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Preview server did not answer at ${url}`);
};

const stop = (child) =>
  new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", () => resolve());
    child.kill();
    setTimeout(() => {
      if (child.exitCode === null && process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
      resolve();
    }, 5_000);
  });

mkdirSync("e2e-metrics", { recursive: true });
const summary = [];
let failed = false;

for (const name of order) {
  const suite = SUITES[name];
  const cwd = path.resolve(suite.dir);
  if (suite.prepare === "e2e-build") {
    if (!existsSync(path.join(cwd, "public", "sandbox-runtime.js"))) {
      console.error("The sandbox runtime is missing. Run npm run build first.");
      process.exit(2);
    }
    rmSync(path.join(cwd, suite.outDir), { recursive: true, force: true });
    const build = spawnSync(process.execPath, [VITE, "build", "--outDir", suite.outDir, "--logLevel", "warn"], {
      cwd,
      stdio: "inherit",
      env: { ...process.env, VITE_ADVISOR_URL: E2E_ADVISOR_URL },
    });
    if (build.status !== 0) process.exit(build.status ?? 1);
  } else if (!existsSync(path.join(cwd, suite.outDir, "index.html"))) {
    console.error(`${suite.dir}/${suite.outDir} is missing. Run npm run build first.`);
    process.exit(2);
  }

  console.log(`\n== ${name}: vite preview on port ${suite.port} (${suite.outDir})`);
  const server = spawn(process.execPath, [VITE, "preview", "--port", String(suite.port), "--strictPort", "--outDir", suite.outDir], {
    cwd,
    stdio: ["ignore", "ignore", "inherit"],
  });
  try {
    await waitFor(`http://localhost:${suite.port}/`);
    const run = spawnSync(process.execPath, [PLAYWRIGHT, "test", `--project=${name}`, "--workers=1"], {
      stdio: "inherit",
      env: { ...process.env, E2E_SUITE: name },
    });
    const resultFile = `e2e-metrics/results-${name}.json`;
    const stats = existsSync(resultFile) ? JSON.parse(readFileSync(resultFile, "utf8")).stats : null;
    summary.push({ name, status: run.status, stats });
    if (run.status !== 0) failed = true;
  } finally {
    await stop(server);
  }
}

console.log("\nEnd-to-end summary");
console.log("| Suite | Passed | Failed | Skipped | Duration (s) | Exit |");
console.log("|-|-|-|-|-|-|");
for (const { name, status, stats } of summary) {
  const s = stats ?? { expected: 0, unexpected: 0, skipped: 0, duration: 0 };
  console.log(`| ${name} | ${s.expected} | ${s.unexpected} | ${s.skipped} | ${(s.duration / 1000).toFixed(1)} | ${status} |`);
}
process.exitCode = failed ? 1 : 0;
