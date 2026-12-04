import { AegisRoot, useRouter, type DraftStorage } from "@aegis/a11y-core";
import { AccessPage } from "./pages/AccessPage";
import { CardPage } from "./pages/CardPage";
import { DetailsPage } from "./pages/DetailsPage";
import { HomePage } from "./pages/HomePage";
import { ManagePage } from "./pages/ManagePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { ReviewPage } from "./pages/ReviewPage";
import { ServicePage } from "./pages/ServicePage";
import { TimePage } from "./pages/TimePage";
import { ClinicStoreProvider, useClinic } from "./state/ClinicStore";
import "./clinic.css";

const normalise = (path: string): string => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

export function Routes() {
  const { path } = useRouter();
  switch (normalise(path)) {
    case "/":
      return <HomePage />;
    case "/book":
      return <ServicePage />;
    case "/book/time":
      return <TimePage />;
    case "/book/details":
      return <DetailsPage />;
    case "/book/access":
      return <AccessPage />;
    case "/book/check":
      return <ReviewPage />;
    case "/book/card":
      return <CardPage />;
    case "/manage":
      return <ManagePage />;
    default:
      return <NotFoundPage />;
  }
}

function Themed({ initialPath }: { initialPath: string | undefined }) {
  const { prefs, setPrefs } = useClinic();
  return (
    <AegisRoot
      theme="clinic"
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
  initialPath?: string | undefined;
  now?: (() => number) | undefined;
  idSeed?: number | undefined;
}

export function App({ storage, initialPath, now, idSeed }: AppProps) {
  return (
    <ClinicStoreProvider storage={storage} now={now} idSeed={idSeed}>
      <Themed initialPath={initialPath} />
    </ClinicStoreProvider>
  );
}
