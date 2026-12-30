// Fails if any public file (tracked, or new and not ignored) mentions an
// event, organiser or tool brand that does not belong in this product's
// public surface. Prints file and line only. This file is excluded because it
// holds the list; vendored third-party code is skipped by lib.mjs and pinned
// by vendor-integrity.mjs. The upstream source name may appear only in the
// files listed in ATTRIBUTION_FILES, whose links and credits need it.
import { eachLine, listPublicFiles, report } from "./lib.mjs";

const SELF = "scripts/scan/generic-branding.mjs";
/** Files whose upstream links and credits name the upstream organisation. */
const ATTRIBUTION_FILES = new Set([
  "THIRD_PARTY_NOTICES.md",
  "docs/chat-accessibility-patch.md",
  "demos/agentic-caller/index.html",
  "demos/agentic-caller/README.md",
]);
const FORBIDDEN = [
  { category: "event name", pattern: /\bkiroween\b/i },
  { category: "tool brand", pattern: /\bkiro\b/i },
  { category: "companion tool name", pattern: /crew-auditor/i },
  { category: "submission platform", pattern: /\bdevpost\b/i },
  { category: "organiser name", pattern: /arbiter hacks/i },
  { category: "event type", pattern: /\bhackathons?\b/i },
  { category: "event name", pattern: /agentic web challenge/i },
  { category: "event venue", pattern: /\bdavos\b/i },
];
const ATTRIBUTION_ONLY = [{ category: "upstream organisation outside the notices", pattern: /cognizant/i }];
const BINARY = /\.(mp4|webm)$/i;

const files = listPublicFiles().filter((path) => path !== SELF && !BINARY.test(path));
const hits = [];
for (const line of eachLine(files)) {
  for (const { category, pattern } of FORBIDDEN) {
    if (pattern.test(line.text)) hits.push({ ...line, category });
  }
  if (ATTRIBUTION_FILES.has(line.path)) continue;
  for (const { category, pattern } of ATTRIBUTION_ONLY) {
    if (pattern.test(line.text)) hits.push({ ...line, category });
  }
}
console.log(`  ${files.length} public files checked`);
process.exitCode = report("generic branding", hits);
