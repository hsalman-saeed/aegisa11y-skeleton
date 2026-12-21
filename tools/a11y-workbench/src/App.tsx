import { AegisRoot, Link, useRouter } from "@aegis/a11y-core";
import { WorkbenchLayout } from "./layout/WorkbenchLayout";
import { AboutPage } from "./pages/AboutPage";
import { ChecklistPage } from "./pages/ChecklistPage";
import { ArchitecturePage } from "./pages/ArchitecturePage";
import { WorkbenchPage } from "./pages/WorkbenchPage";
import { WorkbenchProvider, useWorkbench, type WorkbenchServices } from "./state/WorkbenchContext";
import "./workbench.css";

const normalise = (path: string): string => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

function NotFoundPage() {
  return (
    <WorkbenchLayout title="Page not found">
      <h1>Page not found</h1>
      <p>
        This Workbench page does not exist. <Link to="/">Go to the Workbench</Link>.
      </p>
    </WorkbenchLayout>
  );
}

export function Routes() {
  const { path } = useRouter();
  switch (normalise(path)) {
    case "/":
      return <WorkbenchPage />;
    case "/architecture":
      return <ArchitecturePage />;
    case "/checklist":
      return <ChecklistPage />;
    case "/about":
      return <AboutPage />;
    default:
      return <NotFoundPage />;
  }
}

function Themed({ initialPath }: { initialPath: string | undefined }) {
  const { prefs, setPrefs } = useWorkbench();
  return (
    <AegisRoot
      theme="workbench"
      initialPath={initialPath}
      initialReducedMotion={prefs.reducedMotion}
      onReducedMotionChange={(reducedMotion) => setPrefs({ reducedMotion })}
    >
      <Routes />
    </AegisRoot>
  );
}

export interface AppProps {
  services: WorkbenchServices;
  /** In-memory start path for tests. */
  initialPath?: string | undefined;
}

export function App({ services, initialPath }: AppProps) {
  return (
    <WorkbenchProvider services={services}>
      <Themed initialPath={initialPath} />
    </WorkbenchProvider>
  );
}
