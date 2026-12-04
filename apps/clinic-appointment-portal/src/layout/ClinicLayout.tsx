import {
  ConfirmDialog,
  DATA_CLEARED,
  DeveloperViewSwitch,
  NON_DIAGNOSTIC_NOTICE,
  NOT_LEGAL_ADVICE,
  Notice,
  PageShell,
  ReduceMotionSwitch,
  SYNTHETIC_DATA_BANNER,
  useAnnounce,
} from "@aegis/a11y-core";
import { Suspense, lazy, type ReactNode } from "react";
import { useClinic } from "../state/ClinicStore";

/** Loaded only when the developer view is switched on; absent from the initial bundle. */
const DeveloperLayer = lazy(() => import("../dev/DeveloperLayer"));

export const SITE_NAME = "Harbourside Clinics booking (demo)";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/book", label: "Book an appointment" },
  { to: "/manage", label: "Manage a booking" },
] as const;

export interface ClinicLayoutProps {
  title: string;
  pageKey: string;
  children: ReactNode;
  /** Right-hand summary panel on wide screens; below the content on narrow ones. */
  summary?: ReactNode;
}

export function ClinicLayout({ title, pageKey, children, summary }: ClinicLayoutProps) {
  const { prefs, setPrefs, clearData } = useClinic();
  const announce = useAnnounce();

  return (
    <PageShell
      title={title}
      siteName={SITE_NAME}
      nav={NAV}
      notices={
        <>
          <Notice tone="banner" label="Demo">
            {SYNTHETIC_DATA_BANNER}
          </Notice>
          <Notice tone="info" label="Booking only">
            {NON_DIAGNOSTIC_NOTICE}
          </Notice>
        </>
      }
      aside={
        prefs.developerView ? (
          <Suspense
            fallback={
              <aside aria-label="Developer view" className="aegis-dev-drawer">
                <p>Loading the developer view.</p>
              </aside>
            }
          >
            <DeveloperLayer pageKey={pageKey} pageTitle={title} />
          </Suspense>
        ) : null
      }
      footer={
        <>
          <p>{NOT_LEGAL_ADVICE}</p>
          <div className="aegis-button-row">
            <ConfirmDialog
              triggerLabel="Clear my data"
              title="Clear your data on this device?"
              description="This removes the booking in progress, your bookings and your settings from this browser. It cannot be undone."
              confirmLabel="Yes, clear my data"
              onConfirm={() => {
                clearData();
                announce(DATA_CLEARED);
              }}
            />
            <ReduceMotionSwitch />
            <DeveloperViewSwitch
              on={prefs.developerView}
              onChange={(on) => {
                setPrefs({ developerView: on });
                announce(on ? "Developer view on." : "Developer view off.");
              }}
            />
          </div>
        </>
      }
    >
      {summary ? (
        <div className="clinic-split">
          <div className="clinic-split__main">{children}</div>
          <div className="clinic-split__side">{summary}</div>
        </div>
      ) : (
        children
      )}
    </PageShell>
  );
}
