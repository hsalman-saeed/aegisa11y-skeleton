// Fails if private planning identifiers appear in any public file.
// Patterns are built from prefix lists so this file never matches itself.
import { eachLine, escapeRegExp, listPublicFiles, report } from "./lib.mjs";

const PREFIXES = [
  "FR", "NFR", "BR", "PAR", "TC", "NS", "RULE", "SUB", "DISC", "CRIT", "PRIZE", "THEME",
  "SOL", "ADR", "WP", "TASK", "VERIFY", "CHG-AUD", "DIR-ERR", "AUD-FIND", "DEC-PRD",
  "DEC-UX", "DEC-STRAT", "JRN", "SCR", "CMP", "SCN", "PR", "PR17-CRIT", "RISK", "RISK-S",
  "STRAT-OBJ", "NUM-STRAT", "REQ-OFF", "REQ-DER", "REQ-NSW", "MS", "DEP", "HG", "SPK",
  "ARCH-PARAM", "FOR-FIND", "EXR", "CAR", "ELIG", "SEC", "TECH", "DEADLINE", "STACK",
  "THREAT", "PRIV", "DATASET", "DQ", "SEC-TEST",
];

const prefixPattern = PREFIXES.sort((a, b) => b.length - a.length).map(escapeRegExp).join("|");
const ID_PATTERN = new RegExp(`(?<![A-Za-z0-9-])(?:${prefixPattern})-\\d{3}(?![0-9])`);
const PROJECT_ID_PATTERN = new RegExp(["KRN", "26-"].join(""));

const hits = [];
for (const line of eachLine(listPublicFiles())) {
  if (ID_PATTERN.test(line.text)) hits.push({ ...line, category: "internal traceability id" });
  else if (PROJECT_ID_PATTERN.test(line.text)) hits.push({ ...line, category: "internal project id" });
}
process.exitCode = report("internal ids", hits);
