// Checks the built portals (run `npm run build` first). It reads each
// apps/<portal>/dist/bundle-report.json written by the build and proves:
//  - no portal chunk contains the drift engine, the parser, the sandbox
//    transform, the screenshot library, the request signer, Workbench or
//    advisor proxy code, property-testing or test libraries;
//  - the code that loads on first visit (the entry chunk and everything it
//    imports statically) contains no axe-core and no developer-only module;
//  - the developer layer exists only in a lazily loaded chunk.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const FORBIDDEN_ANYWHERE = [
  { label: "drift engine", test: (m) => m.includes("packages/drift-engine/") || m.includes("@aegis/drift-engine") },
  { label: "@babel parser", test: (m) => m.includes("node_modules/@babel/") },
  { label: "sucrase", test: (m) => m.includes("node_modules/sucrase/") },
  { label: "screenshot library", test: (m) => m.includes("node_modules/html-to-image/") },
  { label: "request signer", test: (m) => m.includes("node_modules/aws4fetch/") },
  { label: "Workbench code", test: (m) => m.startsWith("tools/") || m.includes("@aegis/a11y-workbench") },
  { label: "advisor proxy code", test: (m) => m.startsWith("services/") || m.includes("@aegis/advisor-proxy") },
  { label: "fast-check", test: (m) => m.includes("node_modules/fast-check/") },
  { label: "test library", test: (m) => /node_modules\/(@testing-library|vitest|@vitest|jsdom|zod)\//.test(m) },
];

const DEV_ONLY = [
  { label: "eager axe-core", test: (m) => m.includes("node_modules/axe-core/") },
  { label: "developer layer", test: (m) => /\/src\/dev\//.test(m) },
  { label: "audit drawer", test: (m) => m.endsWith("dev-layer/AuditDrawer.tsx") },
  { label: "guide figure", test: (m) => m.endsWith("aegis-guide/AegisGuide.tsx") },
];

const portals = readdirSync("apps", { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const problems = [];
const summary = [];

for (const portal of portals) {
  const reportPath = path.join("apps", portal, "dist", "bundle-report.json");
  if (!existsSync(reportPath)) {
    problems.push(`${portal}: no build report at ${reportPath.split(path.sep).join("/")}; run npm run build first`);
    continue;
  }
  const { chunks } = JSON.parse(readFileSync(reportPath, "utf8"));
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));

  const eager = new Set();
  const visit = (fileName) => {
    if (eager.has(fileName)) return;
    eager.add(fileName);
    for (const next of byFile.get(fileName)?.imports ?? []) visit(next);
  };
  for (const chunk of chunks) if (chunk.isEntry) visit(chunk.fileName);

  for (const chunk of chunks) {
    for (const moduleId of chunk.modules) {
      for (const rule of FORBIDDEN_ANYWHERE) {
        if (rule.test(moduleId)) problems.push(`${portal}: ${rule.label} found in ${chunk.fileName}`);
      }
      if (eager.has(chunk.fileName)) {
        for (const rule of DEV_ONLY) {
          if (rule.test(moduleId)) problems.push(`${portal}: ${rule.label} loads on first visit (${chunk.fileName})`);
        }
      }
    }
  }

  const devChunk = chunks.find((c) => c.modules.some((m) => /\/src\/dev\/DeveloperLayer\.tsx$/.test(m)));
  if (!devChunk) problems.push(`${portal}: developer layer chunk not found`);
  else if (!devChunk.isDynamicEntry || eager.has(devChunk.fileName)) problems.push(`${portal}: developer layer is not lazily loaded`);

  const eagerBytes = [...eager].reduce((sum, f) => sum + (byFile.get(f)?.bytes ?? 0), 0);
  const lazyBytes = chunks.filter((c) => !eager.has(c.fileName)).reduce((sum, c) => sum + c.bytes, 0);
  summary.push(`${portal}: ${eager.size} first-visit chunk(s), ${eagerBytes} bytes; ${chunks.length - eager.size} lazy chunk(s), ${lazyBytes} bytes`);
}

for (const line of summary) console.log(`  ${line}`);
if (problems.length === 0) {
  console.log(`[pass] portal bundles: ${portals.length} portals checked, 0 problems`);
} else {
  console.log(`[fail] portal bundles: ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  ${p}`);
  process.exitCode = 1;
}
