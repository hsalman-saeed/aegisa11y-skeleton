#!/usr/bin/env node
/**
 * Builds the demo partner site into a folder ready for static hosting.
 *
 *   node demos/agentic-caller/build.mjs [--out <folder>]
 *
 * - Copies the site's own files.
 * - Copies the agent runtime from tools/a11y-workbench/public/runtime, after checking every
 *   file against the SHA-256 pin in scripts/vendor/runtime-hashes.json, so this site runs
 *   the same unmodified runtime as the Workbench and has no second copy in the repository.
 * - Copies the chat accessibility layer (chat-a11y.js and .css) from the Workbench.
 * - Writes the Workbench origin: the source files name the published Workbench,
 *   https://aegisa11y-agentic-workbench.pages.dev. With WORKBENCH_PUBLIC_ORIGIN set, every
 *   copy of that exact origin in the built site's own files becomes the given origin, such
 *   as http://127.0.0.1:8090 for a local check. The runtime and the layer are never changed.
 */
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const PUBLISHED_ORIGIN = "https://aegisa11y-agentic-workbench.pages.dev";
const RUNTIME = path.join(ROOT, "tools/a11y-workbench/public/runtime");
const LAYER = path.join(ROOT, "tools/a11y-workbench/public/agent");
const PIN = path.join(ROOT, "scripts/vendor/runtime-hashes.json");
const SITE_FILES = [
  "index.html",
  "styles.css",
  "site.js",
  "site-actions.js",
  "agent-manifest.json",
  "library_desk.network.json",
  "links.json",
  "agent-mcp.json",
  "_headers",
  ".well-known/nsdeploy.json",
  ".well-known/nsdeploy-agent.json",
  "bridge/action-bridge.html",
  "bridge/agent-manifest.json",
];

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const out = path.resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : path.join(HERE, "dist"));

const originValue = process.env["WORKBENCH_PUBLIC_ORIGIN"]?.trim() || PUBLISHED_ORIGIN;
const origin = new URL(originValue).origin;
if (origin !== originValue.replace(/\/$/, "")) throw new Error("WORKBENCH_PUBLIC_ORIGIN must be an origin such as https://workbench.example");

const walk = (folder) =>
  readdirSync(folder).flatMap((name) => {
    const full = path.join(folder, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

// The runtime must match its pin before it is copied anywhere.
const pin = JSON.parse(readFileSync(PIN, "utf8")).files;
const runtimeFiles = walk(RUNTIME);
const relative = (file) => path.relative(ROOT, file).split(path.sep).join("/");
for (const file of runtimeFiles) {
  const expected = pin[relative(file)];
  const actual = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (expected !== actual) throw new Error(`${relative(file)} does not match its pinned hash. Run npm run scan.`);
}
if (runtimeFiles.length !== Object.keys(pin).length) throw new Error("The runtime folder and its pin list different files.");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let replaced = 0;
for (const name of SITE_FILES) {
  const source = path.join(HERE, name);
  if (!existsSync(source)) throw new Error(`${name} is missing. Build the network first (see README.md).`);
  const target = path.join(out, name);
  mkdirSync(path.dirname(target), { recursive: true });
  const text = readFileSync(source, "utf8");
  const next = text.split(PUBLISHED_ORIGIN).join(origin);
  if (next !== text) replaced += 1;
  writeFileSync(target, next);
}
cpSync(RUNTIME, path.join(out, "runtime"), { recursive: true });
mkdirSync(path.join(out, "agent"), { recursive: true });
for (const name of ["chat-a11y.js", "chat-a11y.css"]) cpSync(path.join(LAYER, name), path.join(out, "agent", name));

console.log(`Demo partner site built in ${path.relative(ROOT, out) || "."}`);
console.log(`Workbench origin: ${origin}${origin === PUBLISHED_ORIGIN ? " (published default)" : ` (in ${replaced} site files)`}`);
console.log(`Runtime: ${runtimeFiles.length} files, every one matches its pinned hash.`);
