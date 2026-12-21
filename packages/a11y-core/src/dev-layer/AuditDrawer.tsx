import { useState } from "react";
import { useAnnounce } from "../announcer/LiveAnnouncer";
import { AegisGuide } from "../aegis-guide/AegisGuide";
import { Button } from "../button/Button";
import { AUTOMATION_CEILING } from "../constants/copy";
import { PanelTabs } from "../menu-tabs/PanelTabs";
import { Notice } from "../notice/Notice";

/**
 * Developer-only audit drawer. Portals load it lazily, and only while the
 * developer view is on. It sits in the page flow after main, so it never
 * covers the focused element. The automated checks load on demand.
 */

/** One quality gate or portal rule, shown in the drawer's quality gates card. */
export interface GateItem {
  name: string;
  description: string;
}

export interface AuditDrawerProps {
  /** Short name of the current page, shown in the heading. */
  pageName: string;
  /** What this page demonstrates for accessibility, in plain words. */
  pageNotes: readonly string[];
  /** Automated checks that guard this portal. */
  qualityGates: readonly GateItem[];
  /** Rules this portal follows. */
  portalRules: readonly GateItem[];
}

interface AuditOutcome {
  violations: { id: string; impact: string; help: string; nodes: number }[];
  passes: number;
  incomplete: number;
}

type AuditStatus = { kind: "idle" } | { kind: "running" } | { kind: "done"; outcome: AuditOutcome } | { kind: "failed" };

const runAxe = async (): Promise<AuditOutcome> => {
  const axe = (await import("axe-core")).default;
  const results = await axe.run(document, { resultTypes: ["violations"] });
  return {
    violations: results.violations.map((v) => ({ id: v.id, impact: v.impact ?? "unknown", help: v.help, nodes: v.nodes.length })),
    passes: results.passes.length,
    incomplete: results.incomplete.length,
  };
};

export function AuditDrawer({ pageName, pageNotes, qualityGates, portalRules }: AuditDrawerProps) {
  const [status, setStatus] = useState<AuditStatus>({ kind: "idle" });
  const announce = useAnnounce();

  const onRun = async (): Promise<void> => {
    setStatus({ kind: "running" });
    announce("Running automated checks on this page.");
    try {
      const outcome = await runAxe();
      setStatus({ kind: "done", outcome });
      announce(
        outcome.violations.length === 0
          ? "Automated checks finished with no violations found."
          : `Automated checks finished with ${outcome.violations.length} violation types found.`,
      );
    } catch {
      setStatus({ kind: "failed" });
      announce("Automated checks could not run on this page.");
    }
  };

  const auditPanel = (
    <div>
      <Notice tone="info" label="Limits">
        {AUTOMATION_CEILING}
      </Notice>
      <Button variant="secondary" onClick={() => void onRun()} disabled={status.kind === "running"} disabledReason="Checks are running.">
        Run automated checks
      </Button>
      {status.kind === "done" ? (
        status.outcome.violations.length === 0 ? (
          <p>No violations found by axe-core. {status.outcome.passes} rules passed; {status.outcome.incomplete} need a manual look.</p>
        ) : (
          <>
            <p>{status.outcome.violations.length} violation types found:</p>
            <ul>
              {status.outcome.violations.map((v) => (
                <li key={v.id}>
                  <code>{v.id}</code> ({v.impact}, {v.nodes} elements): {v.help}
                </li>
              ))}
            </ul>
          </>
        )
      ) : null}
      {status.kind === "failed" ? <p>The automated checks could not run here. Manual testing is still needed.</p> : null}
    </div>
  );

  const notesPanel = (
    <ul>
      {pageNotes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );

  const gatesPanel = (
    <section className="aegis-gates-card" aria-labelledby="aegis-gates-card-title">
      <h3 id="aegis-gates-card-title">Quality gates</h3>
      <h4>Automated checks</h4>
      <ul>
        {qualityGates.map((item) => (
          <li key={item.name}>
            <strong>{item.name}:</strong> {item.description}
          </li>
        ))}
      </ul>
      <h4>Rules this portal follows</h4>
      <ul>
        {portalRules.map((item) => (
          <li key={item.name}>
            <strong>{item.name}:</strong> {item.description}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <aside className="aegis-dev-drawer aegis-no-print" aria-labelledby="aegis-dev-drawer-title">
      <div className="aegis-dev-drawer__head">
        <AegisGuide />
        <h2 id="aegis-dev-drawer-title">Developer view: {pageName}</h2>
      </div>
      <PanelTabs
        label="Developer panels"
        tabs={[
          { id: "audit", label: "Audit", content: auditPanel },
          { id: "page", label: "This page", content: notesPanel },
        ]}
      />
      {gatesPanel}
    </aside>
  );
}
