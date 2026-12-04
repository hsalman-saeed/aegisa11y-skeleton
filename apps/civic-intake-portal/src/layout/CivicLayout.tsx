import {
  ConfirmDialog,
  DATA_CLEARED,
  DeveloperViewSwitch,
  NOT_LEGAL_ADVICE,
  Notice,
  PageShell,
  ReduceMotionSwitch,
  SYNTHETIC_DATA_BANNER,
  useAnnounce,
} from "@aegis/a11y-core";
import { Suspense, lazy, type ReactNode } from "react";
import { useCivic } from "../state/CivicStore";

/** Loaded only when the developer view is switched on; absent from the initial bundle. */
const DeveloperLayer = lazy(() => import("../dev/DeveloperLayer"));

export const SITE_NAME = "Northvale City Services (demo)";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/report", label: "Report a problem" },
  { to: "/status", label: "Status board" },
] as const;

export interface CivicLayoutProps {
  /** Unique page title. */
  title: string;
  /** Short page name for the developer view. */
  pageKey: string;
  children: ReactNode;
}

export function CivicLayout({ title, pageKey, children }: CivicLayoutProps) {
  const { prefs, setPrefs, clearData } = useCivic();
  const announce = useAnnounce();

  return (
    <PageShell
      title={title}
      siteName={SITE_NAME}
      nav={NAV}
      notices={
        <Notice tone="banner" label="Demo">
          {SYNTHETIC_DATA_BANNER}
        </Notice>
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
              description="This removes your saved draft, the reports you made and your settings from this browser. It cannot be undone."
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
      {children}
    </PageShell>
  );
}
