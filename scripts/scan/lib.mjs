// Shared helpers for the safety scans.
// Files are listed with git, so .gitignore rules (private docs, env files,
// node_modules, build output) are respected automatically.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ALWAYS_SKIPPED = new Set(["package-lock.json"]);
const BINARY_EXTENSIONS = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip)$/i;
/**
 * Unmodified third-party code. The content scans skip these folders because
 * their wording and code are not ours; vendor-integrity.mjs pins every file
 * by SHA-256, so nothing can be changed or hidden there without failing.
 */
export const VENDORED_FOLDERS = ["tools/a11y-workbench/public/runtime"];
export const isVendored = (path) => VENDORED_FOLDERS.some((folder) => path === folder || path.startsWith(`${folder}/`));

/** All files git would track: committed, staged or untracked but not ignored. */
export const listPublicFiles = () => {
  const output = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    encoding: "utf8",
  });
  return output
    .split("\0")
    .filter(Boolean)
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => !ALWAYS_SKIPPED.has(path.split("/").pop() ?? ""))
    .filter((path) => !path.startsWith("docs/local-only/"))
    .filter((path) => !isVendored(path))
    .filter((path) => !BINARY_EXTENSIONS.test(path))
    .sort();
};

/** Yields { path, lineNumber, text } for every line of every listed file. */
export function* eachLine(paths) {
  for (const path of paths) {
    let content;
    try {
      content = readFileSync(path, "utf8");
    } catch {
      continue;
    }
    const rows = content.split(/\r?\n/);
    for (let i = 0; i < rows.length; i += 1) {
      yield { path, lineNumber: i + 1, text: rows[i] };
    }
  }
}

/**
 * Prints hits as "path:line category" and never prints the matched text,
 * so a scan can never leak a secret into a terminal or log.
 */
export const report = (name, hits) => {
  if (hits.length === 0) {
    console.log(`[pass] ${name}: 0 hits`);
    return 0;
  }
  console.log(`[fail] ${name}: ${hits.length} hit(s)`);
  for (const hit of hits) {
    console.log(`  ${hit.path}:${hit.lineNumber} ${hit.category}`);
  }
  return 1;
};

export const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
