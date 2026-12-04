// Fails if the clinic portal contains clinical or diagnostic fields or copy.
// The only allowed occurrence is the exact non-diagnostic notice sentence.
import { eachLine, escapeRegExp, listPublicFiles, report } from "./lib.mjs";

const CLINIC_FOLDER = "apps/clinic-appointment-portal/";

const NON_DIAGNOSTIC_NOTICE =
  "This is an administrative booking demo. It does not give medical advice and does not ask about symptoms.";

const TERMS = [
  ["diag", "nos"],
  ["symp", "tom"],
  ["prescrip", "tion"],
  ["medica", "tion"],
  ["dos", "age"],
  ["medical", " history"],
  ["tri", "age"],
  ["clinical", " note"],
  ["icd", "-10"],
  ["blood", " pressure"],
  ["medical", " advice"],
].map((parts) => parts.join(""));

const PATTERN = new RegExp(`\\b(?:${TERMS.map(escapeRegExp).join("|")})`, "i");

const files = listPublicFiles().filter((path) => path.startsWith(CLINIC_FOLDER));
const hits = [];
for (const line of eachLine(files)) {
  const text = line.text.split(NON_DIAGNOSTIC_NOTICE).join(" ");
  if (PATTERN.test(text)) hits.push({ ...line, category: "clinical or diagnostic term" });
}
process.exitCode = report(`clinical terms (${files.length} clinic files)`, hits);
