#!/usr/bin/env node
/**
 * Generates the Workbench "Architecture & verification" manifest from real
 * repository files: the workspaces, every test file grouped by suite, the
 * drift rules and the safety scans. The output has no time stamp, so it
 * only changes when those files change.
 *
 *   node scripts/build/architecture-manifest.mjs          write the manifest
 *   node scripts/build/architecture-manifest.mjs --check  exit 1 if it is out of date
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const OUTPUT = "tools/a11y-workbench/src/generated/architecture-manifest.json";
const WORKSPACE_ROOTS = ["packages", "apps", "tools", "services"];
const TEST_ROOTS = ["packages", "apps", "tools", "services", "scripts"];
const SKIP = new Set(["node_modules", "dist", "dist-e2e", "dist-e2e-default", "coverage", ".vite", "generated"]);

const read = (root, rel) => readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
const toPosix = (p) => p.split(path.sep).join("/");

const workspaces = (root) =>
  WORKSPACE_ROOTS.flatMap((dir) =>
    existsSync(path.join(root, dir))
      ? readdirSync(path.join(root, dir), { withFileTypes: true })
          .filter((e) => e.isDirectory() && existsSync(path.join(root, dir, e.name, "package.json")))
          .map((e) => {
            const rel = `${dir}/${e.name}`;
            const pkg = JSON.parse(read(root, `${rel}/package.json`));
            return { path: rel, name: String(pkg.name), description: String(pkg.description ?? "") };
          })
      : [],
  ).sort((a, b) => a.path.localeCompare(b.path));

const walk = (root, rel, out) => {
  for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) walk(root, child, out);
    else if (/\.test\.(ts|tsx|mjs)$/.test(entry.name)) out.push(child);
  }
};

const count = (text, pattern) => (text.match(pattern) ?? []).length;

const suites = (root) => {
  const files = [];
  for (const dir of TEST_ROOTS) if (existsSync(path.join(root, dir))) walk(root, dir, files);
  const unit = files.sort().map((rel) => {
    const text = read(root, rel);
    const kind = /from\s+["']fast-check["']/.test(text) ? "property" : /@vitest-environment jsdom/.test(text) ? "rendered" : "unit";
    const properties = count(text, /\bfc\.(assert|check)\(/g);
    return { path: rel, kind, ...(properties > 0 ? { properties } : {}) };
  });
  const e2e = existsSync(path.join(root, "e2e"))
    ? readdirSync(path.join(root, "e2e"))
        .filter((f) => f.endsWith(".spec.ts"))
        .sort()
        .map((f) => ({ path: `e2e/${f}`, kind: "e2e" }))
    : [];
  return [...unit, ...e2e];
};

const driftRules = (root) => {
  const text = read(root, "packages/drift-engine/fixtures/rule-slugs.ts");
  const block = /RULE_SLUGS\s*=\s*\[([\s\S]*?)\]/.exec(text)?.[1] ?? "";
  return [...block.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
};

const scans = (root) => {
  const text = read(root, "scripts/scan/run-all.mjs");
  return [...text.matchAll(/\["([^"]+)",\s*"(scripts\/scan\/[^"]+)"\]/g)].map((m) => ({ label: m[1], path: m[2] }));
};

/** Builds the manifest object for the repository at `root`. */
export const buildManifest = (root) => ({
  workspaces: workspaces(root),
  suites: suites(root),
  driftRules: driftRules(root),
  scans: scans(root),
});

export const serialise = (manifest) => `${JSON.stringify(manifest, null, 2)}\n`;

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = process.cwd();
  const next = serialise(buildManifest(root));
  const target = path.join(root, OUTPUT);
  if (process.argv.includes("--check")) {
    const current = existsSync(target) ? readFileSync(target, "utf8").replace(/\r\n/g, "\n") : "";
    if (current !== next) {
      console.log(`[fail] architecture manifest: ${OUTPUT} is out of date; run npm run manifest`);
      process.exitCode = 1;
    } else console.log("[pass] architecture manifest: up to date");
  } else {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, next);
    const m = JSON.parse(next);
    const kinds = m.suites.reduce((acc, s) => ({ ...acc, [s.kind]: (acc[s.kind] ?? 0) + 1 }), {});
    console.log(`Wrote ${toPosix(OUTPUT)}: ${m.workspaces.length} workspaces, suites ${JSON.stringify(kinds)}, ${m.driftRules.length} drift rules, ${m.scans.length} scans.`);
  }
}
