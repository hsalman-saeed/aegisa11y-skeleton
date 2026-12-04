#!/usr/bin/env node
/**
 * aegis-drift: runs the deterministic drift checks over files on disk.
 *
 *   node packages/drift-engine/bin/aegis-drift.mjs [paths...] [--format json|text] [--allowlist file]
 *
 * Exit codes: 0 no blocking findings, 1 blocking findings, 2 usage or allowlist error.
 * Paths in the report are relative to the current directory, with forward slashes.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { analyze, formatText, hasBlocking, parseAllowlist } from "../src/index.ts";

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"]);
const SKIP_DIRECTORIES = new Set(["node_modules", "dist", "build", "coverage", ".vite"]);
const DEFAULT_ALLOWLIST = "drift-allowlist.json";

const fail = (message) => {
  process.stderr.write(`aegis-drift: ${message}\n`);
  process.exit(2);
};

const parseArgs = (argv) => {
  const options = { paths: [], format: "text", allowlist: null, generatedAt: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) fail(`${arg} needs a value.`);
      i += 1;
      return next;
    };
    if (arg === "--format") options.format = value();
    else if (arg.startsWith("--format=")) options.format = arg.slice("--format=".length);
    else if (arg === "--allowlist") options.allowlist = value();
    else if (arg.startsWith("--allowlist=")) options.allowlist = arg.slice("--allowlist=".length);
    else if (arg === "--generated-at") options.generatedAt = value();
    else if (arg === "--help" || arg === "-h") {
      process.stdout.write("Usage: aegis-drift [paths...] [--format json|text] [--allowlist file]\n");
      process.exit(0);
    } else if (arg.startsWith("--")) fail(`unknown option ${arg}.`);
    else options.paths.push(arg);
  }
  if (options.format !== "json" && options.format !== "text") fail('--format must be "json" or "text".');
  if (options.paths.length === 0) options.paths.push("apps");
  return options;
};

const toPosix = (p) => p.split(path.sep).join("/");

const isScanned = (file) => {
  const base = path.basename(file);
  if (/\.test\.[cm]?[jt]sx?$/.test(base) || base.endsWith(".d.ts")) return false;
  return SOURCE_EXTENSIONS.has(path.extname(base));
};

const collect = (target, out) => {
  if (!existsSync(target)) fail(`path not found: ${target}`);
  const stat = statSync(target);
  if (stat.isFile()) {
    if (isScanned(target)) out.push(target);
    return;
  }
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRECTORIES.has(entry.name) && !entry.name.startsWith(".")) collect(path.join(target, entry.name), out);
    } else if (entry.isFile() && isScanned(entry.name)) {
      out.push(path.join(target, entry.name));
    }
  }
};

const options = parseArgs(process.argv.slice(2));
const files = [];
for (const p of options.paths) collect(p, files);

const inputs = [...new Set(files.map((f) => toPosix(path.relative(process.cwd(), path.resolve(f)))))]
  .sort()
  .map((relative) => {
    const match = /^apps\/([^/]+)\//.exec(relative);
    return { path: relative, code: readFileSync(relative, "utf8"), app: match ? match[1] : undefined };
  });

let allowlist = [];
const allowlistPath = options.allowlist ?? (existsSync(DEFAULT_ALLOWLIST) ? DEFAULT_ALLOWLIST : null);
if (allowlistPath !== null) {
  let json;
  try {
    json = JSON.parse(readFileSync(allowlistPath, "utf8"));
  } catch (error) {
    fail(`cannot read allowlist ${allowlistPath}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = parseAllowlist(json);
  if (!parsed.ok) fail(`invalid allowlist ${allowlistPath}:\n  ${parsed.errors.join("\n  ")}`);
  allowlist = parsed.entries;
}

const report = analyze(inputs, { generatedAt: options.generatedAt ?? new Date().toISOString(), allowlist });
process.stdout.write(options.format === "json" ? `${JSON.stringify(report, null, 2)}\n` : formatText(report));
process.exitCode = hasBlocking(report) ? 1 : 0;
