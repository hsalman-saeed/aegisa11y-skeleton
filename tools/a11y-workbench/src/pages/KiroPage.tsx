import { CATCH_LOG_EMPTY, KIRO_CREDIT } from "@aegis/a11y-core";
import manifest from "../generated/kiro-manifest.json";
import catchLog from "../kiro/catch-log.json";
import { WorkbenchLayout } from "../layout/WorkbenchLayout";

export interface ManifestEntry {
  path: string;
  kind: string;
  inclusion?: string;
  description: string;
}

export interface CatchLogEntry {
  date: string;
  caught: string;
  kiroFeature: string;
  commitUrl: string;
}

/** Catch Log entries count only with a real fixing commit in the public repository. */
export const isRealCatch = (entry: CatchLogEntry): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(entry.date) &&
  entry.caught.trim().length > 0 &&
  entry.kiroFeature.trim().length > 0 &&
  /^https:\/\/github\.com\/[^/]+\/[^/]+\/commit\/[0-9a-f]{7,40}$/.test(entry.commitUrl);

const entries: readonly ManifestEntry[] = manifest.entries;
const catches: readonly CatchLogEntry[] = (catchLog as CatchLogEntry[]).filter(isRealCatch);

const SECTIONS = [
  { kind: "spec", title: "Specs", intro: "Feature specs: requirements, design and tasks." },
  { kind: "steering", title: "Steering", intro: "Rules Kiro follows, with when each file is included." },
  { kind: "hook", title: "Hooks", intro: "Automations Kiro runs. All of them are read-only." },
  { kind: "setting", title: "Settings", intro: "Kiro settings files." },
] as const;

export function KiroPage() {
  return (
    <WorkbenchLayout title="How Kiro built and guarded this">
      <h1>How Kiro built and guarded this</h1>
      <p>{KIRO_CREDIT} This list is generated from the real files in the repository's .kiro folder.</p>
      {SECTIONS.map((section) => {
        const items = entries.filter((e) => e.kind === section.kind);
        if (items.length === 0 && section.kind === "setting") return null;
        return (
          <section key={section.kind} aria-labelledby={`kiro-${section.kind}`}>
            <h2 id={`kiro-${section.kind}`}>{section.title}</h2>
            <p>{section.intro}</p>
            {items.length === 0 ? (
              <p>None yet.</p>
            ) : (
              <ul className="wb-list">
                {items.map((item, index) => (
                  <li key={`${item.path}-${index}`}>
                    <code>{item.path}</code>
                    {item.inclusion ? ` (${section.kind === "hook" ? "runs on" : "included"}: ${item.inclusion})` : ""}: {item.description}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <section aria-labelledby="kiro-properties">
        <h2 id="kiro-properties">Correctness properties</h2>
        <p>Property-based tests that check rules over many generated inputs.</p>
        <ul className="wb-list">
          {manifest.properties.map((item) => (
            <li key={item.path}>
              <code>{item.path}</code>: {item.description}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="kiro-catch-log">
        <h2 id="kiro-catch-log">Kiro Catch Log</h2>
        {catches.length === 0 ? (
          <p>{CATCH_LOG_EMPTY}</p>
        ) : (
          <div className="wb-table-wrap">
            <table className="wb-table">
              <caption>Problems Kiro caught, with the commit that fixed each one</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">What was caught</th>
                  <th scope="col">Kiro feature</th>
                  <th scope="col">Fixing commit</th>
                </tr>
              </thead>
              <tbody>
                {catches.map((entry) => (
                  <tr key={entry.commitUrl}>
                    <td>{entry.date}</td>
                    <td>{entry.caught}</td>
                    <td>{entry.kiroFeature}</td>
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
