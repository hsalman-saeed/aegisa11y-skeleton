#!/usr/bin/env node
/**
 * Generates the Workbench "How Kiro built and guarded this" manifest from
 * the real files under .kiro/ on disk, plus the list of property-based
 * test files. The output has no time stamp, so it only changes when the
 * files change.
 *
 *   node scripts/build/kiro-manifest.mjs          write the manifest
 *   node scripts/build/kiro-manifest.mjs --check  exit 1 if it is out of date
 *
 * Settings files are listed by path only; their contents are never read.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const OUTPUT = "tools/a11y-workbench/src/generated/kiro-manifest.json";
const PROPERTY_ROOTS = ["packages", "apps", "tools", "services", "scripts"];
const SKIP = new Set(["node_modules", "dist", "coverage", ".vite", "generated"]);

const toPosix = (p) => p.split(path.sep).join("/");
const read = (root, rel) => readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
const list = (root, rel) => (existsSync(path.join(root, rel)) ? readdirSync(path.join(root, rel)).sort() : []);
const heading = (text) => /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? "";

const frontMatter = (text) => {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  const fields = {};
  if (!match) return fields;
  for (const line of match[1].split("\n")) {
    const pair = /^([A-Za-z]+):\s*"?(.*?)"?\s*$/.exec(line);
    if (pair) fields[pair[1]] = pair[2];
  }
  return fields;
};

const specEntries = (root) => {
  const entries = [];
  for (const spec of list(root, ".kiro/specs")) {
    const dir = `.kiro/specs/${spec}`;
    if (!statSync(path.join(root, dir)).isDirectory()) continue;
    for (const file of list(root, dir).filter((f) => f.endsWith(".md"))) {
      const rel = `${dir}/${file}`;
      const text = read(root, rel);
      let description = heading(text) || `${spec} ${file.replace(/\.md$/, "")}`;
      if (file === "tasks.md") {
        const total = (text.match(/^- \[[ xX]\]/gm) ?? []).length;
        const done = (text.match(/^- \[[xX]\]/gm) ?? []).length;
        description = `${description} (${done} of ${total} tasks done)`;
      }
      entries.push({ path: rel, kind: "spec", description });
    }
  }
  return entries;
};

const steeringEntries = (root) =>
  list(root, ".kiro/steering")
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const rel = `.kiro/steering/${file}`;
      const text = read(root, rel);
      const meta = frontMatter(text);
      const inclusion = meta.inclusion ?? "always";
      const pattern = meta.fileMatchPattern ? ` (${meta.fileMatchPattern})` : "";
      return { path: rel, kind: "steering", inclusion: `${inclusion}${pattern}`, description: heading(text) || file };
    });

const hookEntries = (root) =>
  list(root, ".kiro/hooks")
    .filter((f) => f.endsWith(".json") || f.endsWith(".kiro.hook"))
    .flatMap((file) => {
      const rel = `.kiro/hooks/${file}`;
      let json;
      try {
        json = JSON.parse(read(root, rel));
      } catch {
        return [{ path: rel, kind: "hook", description: "Hook file that could not be read as JSON." }];
      }
      const hooks = Array.isArray(json.hooks) ? json.hooks : [json];
      return hooks.map((hook) => ({
        path: rel,
        kind: "hook",
        inclusion: String(hook.trigger ?? hook.when?.type ?? "unknown trigger"),
        description: `${hook.name ?? file}: ${hook.description ?? "No description."}`,
      }));
    });

const settingEntries = (root) =>
  list(root, ".kiro/settings").map((file) => ({ path: `.kiro/settings/${file}`, kind: "setting", description: "Kiro settings file (contents not shown)." }));

const walk = (root, rel, out) => {
  for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) walk(root, child, out);
    else if (/\.test\.(ts|tsx|mjs)$/.test(entry.name)) out.push(child);
  }
};

const propertyEntries = (root) => {
  const files = [];
  for (const dir of PROPERTY_ROOTS) if (existsSync(path.join(root, dir))) walk(root, dir, files);
  return files
    .sort()
    .map((rel) => ({ rel, text: read(root, rel) }))
    .filter(({ text }) => /from\s+["']fast-check["']/.test(text))
    .map(({ rel, text }) => {
      const count = (text.match(/\bfc\.(assert|check)\(/g) ?? []).length;
      return { path: rel, description: `${count} property-based ${count === 1 ? "check" : "checks"} with fast-check` };
    });
};

/** Builds the manifest object for the repository at `root`. */
export const buildManifest = (root) => ({
  entries: [...specEntries(root), ...steeringEntries(root), ...hookEntries(root), ...settingEntries(root)],
  properties: propertyEntries(root),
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
      console.log(`[fail] kiro manifest: ${OUTPUT} is out of date; run node scripts/build/kiro-manifest.mjs`);
      process.exitCode = 1;
    } else console.log("[pass] kiro manifest: up to date");
  } else {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, next);
    const manifest = JSON.parse(next);
    const kinds = manifest.entries.reduce((acc, e) => ({ ...acc, [e.kind]: (acc[e.kind] ?? 0) + 1 }), {});
    console.log(`Wrote ${toPosix(OUTPUT)}: ${JSON.stringify(kinds)}, ${manifest.properties.length} property test files.`);
  }
}
