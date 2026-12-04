import { AegisRoot, useRouter, type DraftStorage } from "@aegis/a11y-core";
import { CheckPage } from "./pages/CheckPage";
import { DonePage } from "./pages/DonePage";
import { HomePage } from "./pages/HomePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { ReportPage } from "./pages/ReportPage";
import { StatusPage } from "./pages/StatusPage";
import { CivicStoreProvider, useCivic } from "./state/CivicStore";
import "./civic.css";

const normalise = (path: string): string => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

export function Routes() {
  const { path } = useRouter();
  switch (normalise(path)) {
    case "/":
      return <HomePage />;
    case "/report":
      return <ReportPage />;
    case "/report/check":
      return <CheckPage />;
    case "/report/done":
      return <DonePage />;
    case "/status":
      return <StatusPage />;
    default:
      return <NotFoundPage />;
  }
}

function Themed({ initialPath }: { initialPath: string | undefined }) {
  const { prefs, setPrefs } = useCivic();
  return (
    <AegisRoot
      theme="civic"
      initialPath={initialPath}
      initialReducedMotion={prefs.reducedMotion}
      onReducedMotionChange={(reducedMotion) => setPrefs({ reducedMotion })}
    >
      <Routes />
    </AegisRoot>
  );
}

export interface AppProps {
  storage: DraftStorage;
  /** In-memory start path for tests. */
  initialPath?: string | undefined;
  idSeed?: number | undefined;
  today?: (() => string) | undefined;
}

export function App({ storage, initialPath, idSeed, today }: AppProps) {
  return (
    <CivicStoreProvider storage={storage} idSeed={idSeed} today={today}>
      <Themed initialPath={initialPath} />
    </CivicStoreProvider>
  );
}
