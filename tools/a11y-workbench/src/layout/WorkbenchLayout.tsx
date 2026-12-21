import {
  ADVISOR_AVAILABLE,
  AI_NOTICE,
  AUTOMATION_CEILING,
  ConfirmDialog,
  DATA_CLEARED,
  NOT_LEGAL_ADVICE,
  Notice,
  PageShell,
  ReduceMotionSwitch,
  WORKBENCH_NAME,
  advisorReasonCopy,
  useAnnounce,
} from "@aegis/a11y-core";
import type { ReactNode } from "react";
import { useWorkbench } from "../state/WorkbenchContext";

/** Route navigation: links in a navigation landmark, never tabs. */
export const WORKBENCH_NAV = [
  { to: "/", label: "Workbench" },
  { to: "/architecture", label: "Architecture" },
  { to: "/checklist", label: "Manual checklist" },
  { to: "/about", label: "About" },
] as const;

export function AvailabilityLine() {
  const { capability } = useWorkbench();
  if (capability === null) return <p className="wb-availability">Checking whether the AI advisor is available.</p>;
  return (
    <p className="wb-availability">
      {capability.aiAvailable ? ADVISOR_AVAILABLE : advisorReasonCopy(capability.reason ?? "unavailable")}
    </p>
  );
}

export function WorkbenchLayout({ title, children }: { title: string; children: ReactNode }) {
  const { clearData } = useWorkbench();
  const announce = useAnnounce();
  return (
    <PageShell
      title={title}
      siteName={WORKBENCH_NAME}
      navLabel="Workbench"
      nav={WORKBENCH_NAV}
      notices={
        <Notice tone="info" label="AI">
          <p>{AI_NOTICE}</p>
          <AvailabilityLine />
        </Notice>
      }
      footer={
        <>
          <p>{AUTOMATION_CEILING}</p>
          <p>{NOT_LEGAL_ADVICE}</p>
          <div className="aegis-button-row">
            <ConfirmDialog
              triggerLabel="Clear my data"
              title="Clear your Workbench data on this device?"
              description="This removes the audit log, the checklist results and your settings from this browser. It cannot be undone."
              confirmLabel="Yes, clear my data"
              onConfirm={() => {
                clearData();
                announce(DATA_CLEARED);
              }}
            />
            <ReduceMotionSwitch />
          </div>
        </>
      }
    >
      {children}
    </PageShell>
  );
}
