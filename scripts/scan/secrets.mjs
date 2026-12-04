// Fails on likely credentials or tracked environment files.
// Matched values are never printed.
import { eachLine, listPublicFiles, report } from "./lib.mjs";

const files = listPublicFiles();
const PRIVATE_KEY_HEADER = new RegExp(["-----BEGIN", "(?:RSA |EC |OPENSSH |DSA |)", "PRIVATE KEY-----"].join(" ?"));
const AWS_ACCESS_KEY = new RegExp(`(?<![A-Z0-9])(?:${["AK", "IA"].join("")}|${["AS", "IA"].join("")})[A-Z0-9]{16}(?![A-Z0-9])`);
const AWS_SECRET_ASSIGNMENT = /aws_?secret_?access_?key\s*[:=]\s*["']?(?!REPLACE_WITH_)[A-Za-z0-9/+=]{40}(?![A-Za-z0-9/+=])/i;
const BEARER_TOKEN = /\bbearer\s+[A-Za-z0-9\-._~+/]{20,}=*/i;
const GENERIC_TOKEN = /\b(?:api[_-]?key|secret|token|password)\b\s*[:=]\s*["'][A-Za-z0-9\-._~+/]{24,}["']/i;

const hits = [];
for (const path of files) {
  const name = path.split("/").pop() ?? "";
  if (/^\.env(\..+)?$/.test(name) && name !== ".env.example") {
    hits.push({ path, lineNumber: 0, category: "environment file would be tracked" });
  }
}
for (const line of eachLine(files)) {
  if (PRIVATE_KEY_HEADER.test(line.text)) hits.push({ ...line, category: "private key header" });
  if (AWS_ACCESS_KEY.test(line.text)) hits.push({ ...line, category: "cloud access key id" });
  if (AWS_SECRET_ASSIGNMENT.test(line.text)) hits.push({ ...line, category: "cloud secret key" });
  if (BEARER_TOKEN.test(line.text)) hits.push({ ...line, category: "bearer token" });
  if (GENERIC_TOKEN.test(line.text)) hits.push({ ...line, category: "hard-coded token" });
}
process.exitCode = report("secrets", hits);
