/**
 * Built as /site.js. Boots the browser agent runtime inside the assistant
 * section of the Workbench page, and shows this site's own confirmation
 * dialog before the one irreversible action, accept_patch. The dialog's
 * words come from the approved copy; its details come from the page's own
 * read-only check, so no rule is copied here. Adapted from the agent
 * runtime's site.js template (Apache-2.0).
 */
import {
  ACCEPT_DIALOG,
  AGENT_CHAT_LABELS,
  AGENT_GREETING,
  AGENT_PAGE_MISSING,
  AGENT_STATUS_FAILED,
  AGENT_STATUS_NEEDS_KEY,
  AGENT_STATUS_READY,
} from "@aegis/a11y-core";
import type { AcceptArgs } from "./page-api";

interface ConfirmItem {
  action: string;
  origin: string;
  effect: string;
  arguments: Record<string, unknown>;
}

interface Engine {
  mockLLM?: boolean;
  publisherFundedLLM?: boolean;
  byokKey?: string;
  onActionConfirm: (items: ConfirmItem[]) => Promise<boolean>;
  onConsent: (info: unknown) => Promise<string>;
}

interface RuntimeModule {
  boot: (root: Element, options: { originUrl: string; sandboxWorkerUrl: string }) => Promise<{ engine: Engine }>;
}

interface ChatA11yModule {
  applyChatA11y: (root: HTMLElement, options: { labels: Record<string, string> }) => () => void;
  plainName: (text: string) => string;
}

/** The chat accessibility layer (public/agent/chat-a11y.js and .css). Optional: the chat still works without it. */
let chatA11y: ChatA11yModule | null = null;

const loadChatA11y = async (app: HTMLElement): Promise<void> => {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/agent/chat-a11y.css";
  link.setAttribute("data-chat-a11y", "");
  document.head.append(link);
  try {
    chatA11y = (await import(/* @vite-ignore */ new URL("/agent/chat-a11y.js", location.origin).href)) as ChatA11yModule;
    chatA11y.applyChatA11y(app, { labels: { ...AGENT_CHAT_LABELS } });
  } catch (error) {
    console.error("The chat accessibility layer could not load", error);
  }
};

interface DialogWords {
  title: string;
  sentence: string;
  confirm: string;
  decline: string;
}

interface DialogContent extends DialogWords {
  details: Record<string, string>;
  exact: string;
}

const DIALOGS: Readonly<Record<string, DialogWords>> = { accept_patch: ACCEPT_DIALOG };

/** The model the runtime puts in the settings form when an OpenRouter key is pasted (runtime/openrouter-connect.js). */
export const OPENROUTER_KEY_PREFIX = "sk-or-";
export const OPENROUTER_FILLED_MODEL = "google/gemma-4-31b-it:free";

/**
 * Keeps the site's published model for pasted OpenRouter keys. Pasting a key that
 * starts with "sk-or-" makes the runtime fill the Model field with its own OpenRouter
 * default, which would replace the network's model_name. Only in that case, and only
 * when the field did not already hold that model, the field is emptied again, which
 * means "use this site's model". A model the visitor types or picks, and every other
 * provider's key, are left alone.
 */
export const keepSiteModel = (root: ParentNode): void => {
  const key = root.querySelector<HTMLInputElement>("#ns-key");
  const model = root.querySelector<HTMLInputElement>("#ns-model");
  if (!key || !model) return;
  let before = model.value;
  // Capture listeners on the field run before the runtime's own input listener.
  key.addEventListener("input", () => {
    before = model.value;
  }, { capture: true });
  key.addEventListener("input", () => {
    const filledByRuntime = before !== OPENROUTER_FILLED_MODEL && model.value === OPENROUTER_FILLED_MODEL;
    if (key.value.trim().startsWith(OPENROUTER_KEY_PREFIX) && filledByRuntime) model.value = "";
  });
};

let engine: Engine | null = null;
let defaultReview: Engine["onActionConfirm"] | null = null;
let defaultConsent: Engine["onConsent"] | null = null;
let mountRoot: HTMLElement | null = null;

const chatInput = (): HTMLElement | null => mountRoot?.querySelector<HTMLElement>("#ns-input") ?? null;

/** Put focus back in the chat when a dialog or card left it on the page body. */
const keepFocusInChat = (): void => {
  if (document.activeElement === document.body || document.activeElement === null) chatInput()?.focus();
};

const needsKey = (e: Engine): boolean => !e.mockLLM && !e.publisherFundedLLM && (!e.byokKey || e.byokKey === "demo");

/**
 * The readable details of accept_patch, from the page's read-only check.
 * A refusal means no dialog opens and the agent gets the page's reason.
 */
export const reviewDetails = (action: string, args: Record<string, unknown>): { refusal: string } | { details: Record<string, string> } => {
  if (action !== "accept_patch") return { details: {} };
  const page = typeof window === "undefined" ? undefined : window.AegisWorkbenchPage;
  if (!page) return { refusal: AGENT_PAGE_MISSING };
  const check = page.checkAccept({ previewId: String(args["previewId"] ?? "") } satisfies AcceptArgs);
  return check.ok ? { details: check.details } : { refusal: check.reason };
};

export const dialogContent = (item: ConfirmItem): DialogContent | { refusal: string } => {
  const words = DIALOGS[item.action];
  if (!words) return { refusal: AGENT_PAGE_MISSING };
  const review = reviewDetails(item.action, item.arguments);
  if ("refusal" in review) return review;
  return {
    ...words,
    details: review.details,
    exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
  };
};

const finishDialog = (dialog: HTMLDialogElement, resolve: (confirmed: boolean) => void): void => {
  dialog.remove();
  resolve(dialog.returnValue === "confirm");
};

/** A native modal dialog: focus moves in and stays, Escape declines, focus returns on close. */
const openDialog = (content: DialogContent, resolve: (confirmed: boolean) => void): void => {
  const dialog = document.createElement("dialog");
  dialog.className = "wb-review chat-a11y-dialog";
  dialog.setAttribute("aria-labelledby", "wb-review-title");
  const heading = document.createElement("h2");
  heading.id = "wb-review-title";
  heading.textContent = content.title;
  heading.tabIndex = -1;
  heading.autofocus = true;
  const sentence = document.createElement("p");
  sentence.textContent = content.sentence;
  dialog.append(heading, sentence);
  const entries = Object.entries(content.details);
  const exact = document.createElement("details");
  const exactLabel = document.createElement("summary");
  exactLabel.textContent = "Technical details";
  const exactText = document.createElement("pre");
  exactText.textContent = content.exact;
  exact.append(exactLabel, exactText);
  if (entries.length > 0) {
    const list = document.createElement("dl");
    for (const [label, value] of entries) {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = value;
      list.append(term, description);
    }
    dialog.append(list);
  } else {
    exact.open = true;
  }
  const buttons = document.createElement("div");
  buttons.className = "aegis-button-row";
  const confirmButton = document.createElement("button");
  confirmButton.type = "button";
  confirmButton.className = "aegis-button aegis-button--primary";
  confirmButton.textContent = content.confirm;
  confirmButton.addEventListener("click", () => dialog.close("confirm"));
  const declineButton = document.createElement("button");
  declineButton.type = "button";
  declineButton.className = "aegis-button aegis-button--secondary";
  declineButton.textContent = content.decline;
  declineButton.addEventListener("click", () => dialog.close("decline"));
  buttons.append(confirmButton, declineButton);
  dialog.addEventListener("close", () => finishDialog(dialog, resolve));
  // Tab and Shift+Tab wrap inside the dialog instead of leaving it for the browser's own controls.
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const stops = [...dialog.querySelectorAll<HTMLElement>("summary, button")].filter((e) => e.getClientRects().length > 0);
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === heading)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  });
  dialog.append(exact, buttons);
  document.body.append(dialog);
  dialog.showModal();
};

/**
 * Confirms actions before they run. accept_patch gets this page's dialog;
 * anything else gets the runtime's own dialog. A bundle that includes
 * accept_patch with other actions runs nothing.
 */
const review = async (items: ConfirmItem[]): Promise<boolean> => {
  const pageOrigin = location.origin;
  if (items.length > 1 && items.some((i) => i.origin === pageOrigin && Object.hasOwn(DIALOGS, i.action))) {
    throw new Error("Nothing ran. Accept needs its own confirmation, so ask for it on its own.");
  }
  const first = items[0];
  let confirmed: boolean;
  if (items.length === 1 && first && first.origin === pageOrigin && Object.hasOwn(DIALOGS, first.action)) {
    const content = dialogContent(first);
    if ("refusal" in content) throw new Error(content.refusal);
    confirmed = await new Promise<boolean>((resolve) => openDialog(content, resolve));
  } else {
    confirmed = defaultReview ? await defaultReview(items) : false;
  }
  keepFocusInChat();
  return confirmed;
};

/** Names the runtime's consent card and moves focus to its title, then returns focus to the chat. */
const consent = async (info: unknown): Promise<string> => {
  if (!defaultConsent) return "decline";
  const answer = defaultConsent(info);
  const cards = mountRoot?.querySelectorAll("#ns-msgs .ns-consent");
  const card = cards ? cards[cards.length - 1] : undefined;
  const title = card?.querySelector<HTMLElement>(".ns-consent-title");
  if (card && title) {
    const name = title.textContent ?? "";
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", chatA11y ? chatA11y.plainName(name) : name);
    const active = document.activeElement;
    if (!active || active === document.body || active.closest("#agent-app")) {
      title.tabIndex = -1;
      title.focus();
    }
  }
  const decision = await answer;
  keepFocusInChat();
  return decision;
};

/** Boots the runtime once, in the mount the Workbench page created. */
export const startAssistant = async (root: HTMLElement): Promise<Engine | null> => {
  mountRoot = root;
  const status = root.querySelector<HTMLElement>("[data-assistant-status]");
  const app = root.querySelector("#agent-app");
  try {
    if (!app) throw new Error("The assistant mount is missing.");
    const { boot } = (await import(/* @vite-ignore */ new URL("/runtime/index.js", location.origin).href)) as RuntimeModule;
    const booted = await boot(app, {
      originUrl: `${location.origin}/`,
      sandboxWorkerUrl: new URL("/runtime/sandbox-worker.js", location.origin).href,
    });
    engine = booted.engine;
    keepSiteModel(app);
    if (app instanceof HTMLElement) await loadChatA11y(app);
    defaultReview = engine.onActionConfirm;
    engine.onActionConfirm = review;
    defaultConsent = engine.onConsent;
    engine.onConsent = consent;
    const keyNeeded = needsKey(engine);
    if (status) status.textContent = keyNeeded ? AGENT_STATUS_NEEDS_KEY : AGENT_STATUS_READY;
    if (!keyNeeded) {
      const first = root.querySelector("#ns-msgs .ns-msg.bot");
      if (first) first.textContent = AGENT_GREETING;
    }
    return engine;
  } catch (error) {
    if (status) status.textContent = AGENT_STATUS_FAILED;
    console.error("Assistant startup failed", error);
    return null;
  }
};
