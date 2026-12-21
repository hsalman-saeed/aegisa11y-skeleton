import { CATCH_LOG_EMPTY } from "@aegis/a11y-core";
import catchLog from "../catch-log/catch-log.json";
import manifest from "../generated/architecture-manifest.json";
import { WorkbenchLayout } from "../layout/WorkbenchLayout";

export interface CatchLogEntry {
  date: string;
  caught: string;
  verificationGate: string;
  commitUrl: string;
}

/** Catch Log entries count only with a real fixing commit in the public repository. */
export const isRealCatch = (entry: CatchLogEntry): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
  entry.caught.trim().length > 0 &&
  entry.verificationGate.trim().length > 0 &&
  /^https:\/\/github\.com\/[^/]+\/[^/]+\/commit\/[0-9a-f]{7,40}$/.test(entry.commitUrl);

const catches: readonly CatchLogEntry[] = (catchLog as CatchLogEntry[]).filter(isRealCatch);

const STACK = [
  "React 19 and TypeScript in strict mode",
  "Radix UI dialog and tabs primitives",
  "@babel/parser for the syntax-tree drift engine",
  "Sucrase, axe-core, fast-check and html-to-image inside the sandbox frame",
  "Vite builds, Vitest unit tests and Playwright browser tests",
  "Cloudflare Pages, Workers and Durable Objects",
  "Amazon Bedrock with Amazon Nova Pro and Bedrock Guardrails",
] as const;

const SUITES = [
  { kind: "property", title: "Property-based tests", intro: "fast-check properties checked over many generated inputs." },
  { kind: "rendered", title: "Rendered-state tests", intro: "Every core screen state rendered in jsdom and checked with axe-core." },
  { kind: "unit", title: "Unit tests", intro: "Proxy layers, drift rules, render safety, the sandbox protocol and build scripts." },
  { kind: "e2e", title: "Real-browser tests", intro: "Playwright in Chromium against the production builds. Any request to another origin fails the test." },
] as const;

export function ArchitecturePage() {
  return (
    <WorkbenchLayout title="Architecture & verification">
      <h1>Architecture &amp; verification</h1>
      <p>
        AegisA11y Skeleton is one npm workspace monorepo. A shared accessible foundation feeds two different portals, and the same
        deterministic checks guard all of them: on the command line, in any CI pipeline and in this Workbench. Everything on this page is
        generated from the real repository files.
      </p>

      <section aria-labelledby="arch-workspaces">
        <h2 id="arch-workspaces">Workspaces</h2>
        <ul className="wb-list">
          {manifest.workspaces.map((w) => (
            <li key={w.path}>
              <code>{w.path}</code>: {w.description}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="arch-stack">
        <h2 id="arch-stack">Technology</h2>
        <ul className="wb-list">
          {STACK.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="arch-verification">
        <h2 id="arch-verification">Automated verification suite</h2>
        {SUITES.map((suite) => {
          const files = manifest.suites.filter((s) => s.kind === suite.kind);
          return (
            <section key={suite.kind} aria-labelledby={`arch-suite-${suite.kind}`}>
              <h3 id={`arch-suite-${suite.kind}`}>
                {suite.title} ({files.length} {files.length === 1 ? "file" : "files"})
              </h3>
              <p>{suite.intro}</p>
              <ul className="wb-list">
                {files.map((f) => (
                  <li key={f.path}>
                    <code>{f.path}</code>
                    {"properties" in f && typeof f.properties === "number"
                      ? `: ${f.properties} property-based ${f.properties === 1 ? "check" : "checks"}`
                      : ""}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <section aria-labelledby="arch-drift">
          <h3 id="arch-drift">Drift engine rules ({manifest.driftRules.length})</h3>
          <p>One pure syntax-tree analysis, called with the same inputs by the command line and this Workbench, so results are identical.</p>
          <ul className="wb-list">
            {manifest.driftRules.map((rule) => (
              <li key={rule}>
                <code>{rule}</code>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="arch-scans">
          <h3 id="arch-scans">Repository security and purity scans ({manifest.scans.length})</h3>
          <p>
            <code>npm run scan</code> runs each one over every public file and reports file and line only, never the matched text.
          </p>
          <ul className="wb-list">
            {manifest.scans.map((scan) => (
              <li key={scan.path}>
                {scan.label}: <code>{scan.path}</code>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <section aria-labelledby="arch-catch-log">
        <h2 id="arch-catch-log">Verified Engineering Catch Log</h2>
        {catches.length === 0 ? (
          <p>{CATCH_LOG_EMPTY}</p>
        ) : (
          <div className="wb-table-wrap">
            <table className="wb-table">
              <caption>Defects caught by the verification gates, with the commit that fixed each one</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">What was caught</th>
                  <th scope="col">Verification gate</th>
                  <th scope="col">Fixing commit</th>
                </tr>
              </thead>
              <tbody>
                {catches.map((entry) => (
                  <tr key={`${entry.commitUrl}-${entry.caught.slice(0, 20)}`}>
                    <td>{entry.date}</td>
                    <td>{entry.caught}</td>
                    <td>{entry.verificationGate}</td>
                    <td>
                      <a href={entry.commitUrl}>Commit {entry.commitUrl.split("/").pop()?.slice(0, 7)}</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </WorkbenchLayout>
  );
}
