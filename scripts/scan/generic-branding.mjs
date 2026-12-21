// Fails if any git-tracked file mentions an event, organiser or tool brand
// that does not belong in this product's public surface. Prints file and
// line only. This file is the only one excluded, because it holds the list.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { report } from "./lib.mjs";

const SELF = "scripts/scan/generic-branding.mjs";
const FORBIDDEN = [
  { category: "event name", pattern: /\bkiroween\b/i },
  { category: "tool brand", pattern: /\bkiro\b/i },
  { category: "companion tool name", pattern: /crew-auditor/i },
  { category: "submission platform", pattern: /\bdevpost\b/i },
  { category: "organiser name", pattern: /arbiter hacks/i },
];
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip|mp4|webm)$/i;

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter((path) => path && path !== SELF && !BINARY.test(path));

const hits = [];
for (const path of files) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    continue; // deleted in the working tree but still in the index
  }
  text.split(/\r?\n/).forEach((line, index) => {
    for (const { category, pattern } of FORBIDDEN) {
      if (pattern.test(line)) hits.push({ path, lineNumber: index + 1, category });
    }
  });
}
console.log(`  ${files.length} tracked files checked`);
process.exitCode = report("generic branding", hits);
