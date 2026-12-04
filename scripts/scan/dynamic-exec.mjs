// Fails on dynamic code execution or raw HTML injection anywhere except the
// single sandbox frame runtime of the Workbench, which runs untrusted code
// only inside an isolated, network-blocked frame.
import { eachLine, listPublicFiles, report } from "./lib.mjs";

const ALLOWED_FILE = "tools/a11y-workbench/src/sandbox/frame-runtime.ts";

const PATTERNS = [
  { category: "dynamic evaluation", pattern: new RegExp(`\\b${["ev", "al"].join("")}\\s*\\(`) },
  { category: "function constructor", pattern: new RegExp(`\\bnew\\s+${["Func", "tion"].join("")}\\s*\\(`) },
  { category: "raw html injection prop", pattern: new RegExp(["dangerously", "Set", "Inner", "HTML"].join("")) },
  { category: "document write", pattern: new RegExp(`\\bdocument\\.${["wri", "te"].join("")}(?:ln)?\\s*\\(`) },
];

const files = listPublicFiles().filter((path) => path !== ALLOWED_FILE);
const hits = [];
for (const line of eachLine(files)) {
  for (const { category, pattern } of PATTERNS) {
    if (pattern.test(line.text)) hits.push({ ...line, category });
  }
}
process.exitCode = report("dynamic execution", hits);
