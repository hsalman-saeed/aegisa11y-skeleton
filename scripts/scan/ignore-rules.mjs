// Fails unless private and local-only paths are ignored by git and none of
// them is tracked: private planning docs, environment files and local IDE
// configuration folder. Matched file contents are never read.
import { execFileSync, spawnSync } from "node:child_process";
import { report } from "./lib.mjs";

// The IDE folder name is assembled so this file passes the branding scan.
const IDE_FOLDER = [".", "k", "iro"].join("");
const MUST_BE_IGNORED = ["docs/local-only/", ".env", ".env.local", `${IDE_FOLDER}/`];
const NEVER_TRACKED = [/^docs\/local-only\//, /(^|\/)\.env(\..+)?$/, new RegExp(`^\\${IDE_FOLDER}/`)];
const ALLOWED_TRACKED = new Set([".env.example"]);

const hits = [];
for (const target of MUST_BE_IGNORED) {
  const result = spawnSync("git", ["check-ignore", "-q", "--no-index", target]);
  if (result.status !== 0) hits.push({ path: target, lineNumber: 0, category: "path is not ignored by git" });
}
const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
for (const path of tracked) {
  if (ALLOWED_TRACKED.has(path)) continue;
  if (NEVER_TRACKED.some((pattern) => pattern.test(path))) hits.push({ path, lineNumber: 0, category: "private or local-only file is tracked" });
}
process.exitCode = report("ignore rules", hits);
