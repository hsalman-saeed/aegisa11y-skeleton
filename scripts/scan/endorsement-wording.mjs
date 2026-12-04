// Fails on wording that claims endorsement by judges, sponsors or organisers.
// An optional private list of names can be kept outside the public repo in
// docs/local-only/endorsement-names.txt (one name per line); it is never
// committed. Without it, only the phrase checks run.
import { existsSync, readFileSync } from "node:fs";
import { eachLine, escapeRegExp, listPublicFiles, report } from "./lib.mjs";

const PHRASES = [
  ["endorsed", "by"],
  ["approved", "by", "judges"],
  ["approved", "by", "the", "judges"],
  ["judge", "approved"],
  ["recommended", "by", "the", "judges"],
  ["officially", "endorsed"],
  ["certified", "by", "AWS"],
].map((parts) => parts.join(" "));

const NAMES_FILE = "docs/local-only/endorsement-names.txt";
const names = existsSync(NAMES_FILE)
  ? readFileSync(NAMES_FILE, "utf8")
      .split(/\r?\n/)
      .map((n) => n.trim())
      .filter(Boolean)
  : [];

const phrasePattern = new RegExp(PHRASES.map((p) => escapeRegExp(p).replace(/ /g, "[\\s-]+")).join("|"), "i");
const namePattern = names.length > 0 ? new RegExp(names.map(escapeRegExp).join("|"), "i") : null;

const hits = [];
for (const line of eachLine(listPublicFiles())) {
  if (phrasePattern.test(line.text)) hits.push({ ...line, category: "endorsement claim" });
  if (namePattern?.test(line.text)) hits.push({ ...line, category: "listed private name" });
}
console.log(`  private name list: ${names.length > 0 ? `${names.length} name(s) loaded` : "not present, phrase checks only"}`);
process.exitCode = report("endorsement wording", hits);
