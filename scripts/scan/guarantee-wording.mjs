// Fails on wording that claims guaranteed or certified accessibility
// or legal compliance. Phrases are assembled from parts so this file
// never matches itself.
import { eachLine, escapeRegExp, listPublicFiles, report } from "./lib.mjs";

const PHRASES = [
  ["100%", "WCAG"],
  ["100%", "accessible"],
  ["100%", "compliant"],
  ["ADA", "compliant"],
  ["EAA", "compliant"],
  ["legally", "compliant"],
  ["fully", "compliant"],
  ["fully", "WCAG", "compliant"],
  ["full", "compliance"],
  ["guaranteed", "accessible"],
  ["guarantees", "compliance"],
  ["certified", "accessible"],
].map((parts) => parts.join(" "));

const PATTERN = new RegExp(PHRASES.map((p) => escapeRegExp(p).replace(/ /g, "[\\s-]+")).join("|"), "i");

const hits = [];
for (const line of eachLine(listPublicFiles())) {
  if (PATTERN.test(line.text)) hits.push({ ...line, category: "guarantee or compliance claim" });
}
process.exitCode = report("guarantee wording", hits);
