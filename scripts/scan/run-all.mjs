// Runs every safety scan one after another and prints a summary.
import { spawnSync } from "node:child_process";

const SCANS = [
  ["Internal ids", "scripts/scan/internal-ids.mjs"],
  ["Secrets", "scripts/scan/secrets.mjs"],
  ["Ignore rules", "scripts/scan/ignore-rules.mjs"],
  ["Guarantee wording", "scripts/scan/guarantee-wording.mjs"],
  ["Clinical terms", "scripts/scan/clinical-terms.mjs"],
  ["Endorsement wording", "scripts/scan/endorsement-wording.mjs"],
  ["Dynamic execution", "scripts/scan/dynamic-exec.mjs"],
  ["Generic branding", "scripts/scan/generic-branding.mjs"],
  ["Vendor integrity", "scripts/scan/vendor-integrity.mjs"],
];

const results = [];
for (const [label, file] of SCANS) {
  const run = spawnSync(process.execPath, [file], { encoding: "utf8" });
  process.stdout.write(run.stdout ?? "");
  process.stderr.write(run.stderr ?? "");
  results.push({ label, passed: run.status === 0 });
}

console.log("\nSafety scan summary");
console.log("| Scan | Result |");
console.log("|-|-|");
for (const { label, passed } of results) console.log(`| ${label} | ${passed ? "PASS" : "FAIL"} |`);

const failed = results.filter((r) => !r.passed).length;
console.log(failed === 0 ? "\nAll scans passed." : `\n${failed} scan(s) failed.`);
process.exitCode = failed === 0 ? 0 : 1;
