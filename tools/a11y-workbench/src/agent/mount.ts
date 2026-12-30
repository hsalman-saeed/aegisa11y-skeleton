/**
 * Keeps one assistant mount for the whole visit. React renders only an empty
 * host element; this module creates the runtime's mount once, moves it into
 * the host when the Workbench page mounts and takes it out when the page
 * unmounts, so the runtime boots exactly once, also under StrictMode's
 * double mount, and keeps its chat when the developer visits another page.
 */
import { AGENT_STATUS_CONNECTING, AGENT_STATUS_FAILED, AGENT_STATUS_OFF } from "@aegis/a11y-core";

export interface AssistantModule {
  startAssistant(root: HTMLElement): Promise<unknown>;
}

export type AssistantLoader = () => Promise<AssistantModule>;

/** Loads the built /site.js from this origin. Used by the real Workbench only. */
export const loadSiteModule: AssistantLoader = () =>
  import(/* @vite-ignore */ new URL("/site.js", location.origin).href) as Promise<AssistantModule>;

let mount: HTMLElement | null = null;
let started = false;

const slot = (name: string): HTMLElement => {
  const element = document.createElement("div");
  element.setAttribute("data-ns-slot", name);
  return element;
};

const buildMount = (): HTMLElement => {
  const wrap = document.createElement("div");
  wrap.className = "wb-assistant-mount";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.setAttribute("data-assistant-status", "");
  status.className = "wb-meta";
  status.textContent = AGENT_STATUS_CONNECTING;
  const app = document.createElement("div");
  app.id = "agent-app";
  const panels = document.createElement("div");
  panels.className = "wb-assistant-panels";
  panels.append(slot("chat"), slot("agents"));
  app.append(slot("header"), panels, slot("settings"));
  wrap.append(status, app);
  return wrap;
};

const setStatus = (root: HTMLElement, text: string): void => {
  const status = root.querySelector("[data-assistant-status]");
  if (status) status.textContent = text;
};

/** Moves the single mount into host, boots it the first time, and returns the cleanup. */
export const attachAssistant = (host: HTMLElement, loader: AssistantLoader | undefined): (() => void) => {
  const root = mount ?? buildMount();
  mount = root;
  host.append(root);
  if (!loader) {
    if (!started) setStatus(root, AGENT_STATUS_OFF);
  } else if (!started) {
    started = true;
    loader()
      .then((module) => module.startAssistant(root))
      .catch(() => setStatus(root, AGENT_STATUS_FAILED));
  }
  return () => {
    if (root.parentElement === host) root.remove();
  };
};
