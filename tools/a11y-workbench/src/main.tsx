import { browserStorage, createDraftStorage } from "@aegis/a11y-core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { configuredAdvisorUrl, createAdvisorClient } from "./advisor/client";
import { loadSiteModule } from "./agent/mount";
import { createIframeSandbox } from "./sandbox/host";

const container = document.getElementById("root");
if (!container) throw new Error("The page is missing its root element.");

const services = {
  storage: createDraftStorage(browserStorage()),
  sandboxFactory: createIframeSandbox,
  advisor: createAdvisorClient(configuredAdvisorUrl()),
  assistantLoader: loadSiteModule,
};

createRoot(container).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);
