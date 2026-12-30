// Fails unless every vendored third-party file is byte-identical to its
// pinned SHA-256, no pinned file is missing and no unpinned file was added.
// The other scans skip the vendored folder (see lib.mjs); this scan is what
// keeps that exclusion honest. Prints paths only.
//
//   node scripts/scan/vendor-integrity.mjs          verify
//   node scripts/scan/vendor-integrity.mjs --pin    rewrite the pin after a deliberate upgrade
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { report, VENDORED_FOLDERS } from "./lib.mjs";

const PIN_FILE = "scripts/vendor/runtime-hashes.json";

const walk = (folder) => {
  const out = [];
  for (const name of readdirSync(folder)) {
    const full = path.join(folder, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full.split(path.sep).join("/"));
  }
  return out;
};

const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

const current = {};
for (const folder of VENDORED_FOLDERS) {
  if (!existsSync(folder)) continue;
  for (const file of walk(folder).sort()) current[file] = sha256(file);
}

if (process.argv.includes("--pin")) {
  writeFileSync(PIN_FILE, `${JSON.stringify({ folders: VENDORED_FOLDERS, files: current }, null, 2)}\n`);
  console.log(`Pinned ${Object.keys(current).length} vendored files in ${PIN_FILE}.`);
  process.exit(0);
}

const pinned = JSON.parse(readFileSync(PIN_FILE, "utf8"));
const hits = [];
for (const folder of VENDORED_FOLDERS) {
  if (!existsSync(folder)) hits.push({ path: folder, lineNumber: 0, category: "vendored folder is missing" });
}
for (const [file, hash] of Object.entries(pinned.files)) {
  if (!(file in current)) hits.push({ path: file, lineNumber: 0, category: "pinned file is missing" });
  else if (current[file] !== hash) hits.push({ path: file, lineNumber: 0, category: "file differs from its pinned hash" });
}
for (const file of Object.keys(current)) {
  if (!(file in pinned.files)) hits.push({ path: file, lineNumber: 0, category: "file is not in the pin" });
}
console.log(`  ${Object.keys(pinned.files).length} pinned vendored files checked`);
process.exitCode = report("vendor integrity", hits);
