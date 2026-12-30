// @ts-check
/**
 * chat-a11y.js: an accessibility layer for the agent network browser runtime's
 * chat panel (runtime/ui.js), applied from outside without editing the runtime.
 * MIT licence. Pair it with chat-a11y.css. See docs/chat-accessibility-patch.md.
 *
 *   import { applyChatA11y } from "./agent/chat-a11y.js";
 *   const dispose = applyChatA11y(document.querySelector("#agent-app"), { labels });
 *
 * Every fix is idempotent and re-applied by a MutationObserver, because the
 * runtime re-renders parts of the panel (New chat, Save and start, agent cards).
 * It reads only the runtime's DOM and its documented storage names.
 */

/** Storage names the runtime uses for the key applied in this tab (runtime/byok.js). */
export const TAB_ITEMS = ["nsweb-byok-tab-key", "nsweb-byok-key", "nsweb-byok-router", "nsweb-byok-model"];
/** The runtime's saved setups in localStorage (runtime/byok.js). */
export const PROFILES_ITEM = "nsweb-byok-profiles-v1";
/** Set before the reload that follows deleting the setup in use, read once after it. */
export const DELETED_FLAG = "chat-a11y-setup-deleted";

/**
 * @typedef {object} ChatA11yLabels
 * @property {string} input        Visible label for the chat message box.
 * @property {string} you          Prefix screen readers hear before the visitor's messages.
 * @property {string} assistant    Prefix screen readers hear before the assistant's messages.
 * @property {string} deleted      Announced after a deleted setup's key is cleared and the page reloads.
 * @property {string} agentState   Template for an agent card's state, with {state} in it.
 * @property {string} closeDialog  Name of the agent inspector's close button.
 */

/** @type {ChatA11yLabels} */
export const DEFAULT_LABELS = {
  input: "Message to the assistant",
  you: "You:",
  assistant: "Assistant:",
  deleted: "Setup deleted. Its key was cleared from this tab, and the page reloaded so it is no longer used.",
  agentState: "State: {state}.",
  closeDialog: "Close",
};

/**
 * Strips leading symbols, such as an emoji, from a card title used as a name.
 * @param {string} text
 */
export const plainName = (text) => text.replace(/^[^\p{L}\p{N}]+/u, "").trim();

const LABEL_CLASS = "chat-a11y-label";
const HIDDEN_CLASS = "chat-a11y-visually-hidden";

/**
 * @param {Document} doc
 * @param {string} text
 */
const hiddenSpan = (doc, text) => {
  const span = doc.createElement("span");
  span.className = HIDDEN_CLASS;
  span.textContent = text;
  return span;
};

/**
 * 1. A visible label bound to the message box.
 * @param {HTMLElement} root
 * @param {ChatA11yLabels} labels
 */
const labelInput = (root, labels) => {
  const input = root.querySelector("#ns-input");
  if (!input || input.labels?.length) return;
  const label = root.ownerDocument.createElement("label");
  label.className = LABEL_CLASS;
  label.htmlFor = "ns-input";
  label.textContent = labels.input;
  input.before(label);
};

/**
 * 13. Settings hints tied to their fields, and the settings message announced.
 * @param {HTMLElement} root
 */
const linkHints = (root) => {
  for (const hint of root.querySelectorAll(".ns-settings-body .ns-hint, .ns-settings .ns-hint")) {
    const field = hint.closest("label")?.querySelector("input, select, textarea") ?? hint.previousElementSibling?.querySelector?.("input, select, textarea");
    if (!field) continue;
    if (!hint.id) hint.id = `chat-a11y-hint-${Math.random().toString(36).slice(2, 10)}`;
    const ids = new Set((field.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
    if (!ids.has(hint.id)) {
      ids.add(hint.id);
      field.setAttribute("aria-describedby", [...ids].join(" "));
    }
  }
  const profileHint = root.querySelector("#ns-profile-hint");
  if (profileHint && profileHint.getAttribute("role") !== "status") profileHint.setAttribute("role", "status");
};

/**
 * 8. Agent cards work by keyboard and say their state in text.
 * @param {HTMLElement} root
 * @param {ChatA11yLabels} labels
 */
const agentCards = (root, labels) => {
  for (const card of root.querySelectorAll(".ns-anode")) {
    if (!(card instanceof HTMLElement)) continue;
    if (card.getAttribute("role") !== "button") {
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          card.click();
        }
      });
    }
    const dot = card.querySelector(".ns-adot");
    const state = dot?.getAttribute("title") ?? "";
    const stateText = labels.agentState.replace("{state}", state);
    let hidden = card.querySelector(`.${HIDDEN_CLASS}`);
    if (state && !hidden) {
      hidden = hiddenSpan(root.ownerDocument, stateText);
      card.append(hidden);
    } else if (hidden && hidden.textContent !== stateText) {
      hidden.textContent = stateText;
    }
    dot?.setAttribute("aria-hidden", "true");
  }
};

/**
 * 9 (part). Multi-choice checkboxes in a chat form get a group named by their label.
 * @param {HTMLElement} root
 */
const groupCheckboxes = (root) => {
  for (const group of root.querySelectorAll(".ns-w-multi")) {
    if (group.getAttribute("role") === "group") continue;
    const label = group.parentElement?.querySelector(".ns-w-label");
    group.setAttribute("role", "group");
    if (label) {
      if (!label.id) label.id = `chat-a11y-group-${Math.random().toString(36).slice(2, 10)}`;
      group.setAttribute("aria-labelledby", label.id);
    }
  }
};

/**
 * 10 (inspector). The agent inspector becomes a named modal dialog: focus moves
 * in, stays in, Escape closes it, and focus returns to the card that opened it.
 * @param {HTMLElement} root
 * @param {ChatA11yLabels} labels
 * @param {{ opener: HTMLElement | null }} state
 */
const inspector = (root, labels, state) => {
  const modal = root.querySelector("#ns-modal");
  const card = root.querySelector("#ns-modal-card");
  if (!(modal instanceof HTMLElement) || !(card instanceof HTMLElement)) return;
  if (card.getAttribute("role") !== "dialog") {
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.tabIndex = -1;
  }
  const heading = card.querySelector("h4");
  if (heading) {
    if (!heading.id) heading.id = "chat-a11y-inspector-title";
    card.setAttribute("aria-labelledby", heading.id);
  }
  const close = card.querySelector(".ns-modal-close");
  if (close && close.getAttribute("aria-label") !== labels.closeDialog) close.setAttribute("aria-label", labels.closeDialog);
  const open = !modal.hidden;
  if (open && !card.contains(root.ownerDocument.activeElement)) {
    const active = root.ownerDocument.activeElement;
    if (active instanceof HTMLElement && !modal.contains(active)) state.opener = active;
    (close instanceof HTMLElement ? close : card).focus();
  }
  if (!open && state.opener) {
    const back = state.opener;
    state.opener = null;
    if (back.isConnected) back.focus();
  }
};

/**
 * @param {HTMLElement} root
 */
const focusables = (root) =>
  /** @type {HTMLElement[]} */ ([...root.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")]).filter(
    (e) => !(/** @type {HTMLButtonElement} */ (e).disabled) && e.getClientRects().length > 0,
  );

/**
 * Applies every fix to one mounted chat panel.
 * @param {HTMLElement} root The element the runtime was booted in (its mount, such as #agent-app).
 * @param {{ labels?: Partial<ChatA11yLabels>, announcer?: HTMLElement, reload?: () => void }} [options]
 * @returns {() => void} Removes the observer and listeners. The DOM fixes stay.
 */
export function applyChatA11y(root, options = {}) {
  const doc = root.ownerDocument;
  const view = doc.defaultView ?? window;
  /** @type {ChatA11yLabels} */
  const labels = { ...DEFAULT_LABELS, ...options.labels };
  root.classList.add("chat-a11y");
  // 11. Who wrote each message, for screen readers, from CSS generated content.
  root.style.setProperty("--chat-a11y-you", JSON.stringify(`${labels.you} `));
  root.style.setProperty("--chat-a11y-assistant", JSON.stringify(`${labels.assistant} `));

  // 2. One polite region announces each finished reply or error. The message list
  // itself is not a live region: replies stream in, and the runtime's working line
  // already has its own status role.
  const announcer = options.announcer ?? doc.createElement("div");
  if (!options.announcer) {
    announcer.className = HIDDEN_CLASS;
    // Inline, so it holds even without the stylesheet. Screen readers still read text at
    // opacity 0, but tools that count the visible copies of a reply, such as a check
    // waiting for an answer, do not see this second copy.
    Object.assign(announcer.style, { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap", opacity: "0" });
    announcer.setAttribute("role", "status");
    announcer.setAttribute("aria-live", "polite");
    announcer.setAttribute("data-chat-a11y-announcer", "");
    root.prepend(announcer);
  }
  const announce = (/** @type {string} */ text) => {
    announcer.textContent = "";
    view.setTimeout(() => {
      announcer.textContent = text;
    }, 50);
  };
  if (view.sessionStorage?.getItem(DELETED_FLAG)) {
    view.sessionStorage.removeItem(DELETED_FLAG);
    announce(labels.deleted);
  }

  /** Bot messages present when a turn starts; the ones added during it are its reply. */
  let before = new Set();
  /** @type {string | null} */
  let turnActive = null;
  const replyBubbles = () => [...root.querySelectorAll("#ns-msgs > .ns-msg.bot")].filter((b) => !b.classList.contains("ns-turn-status") && !b.classList.contains("ns-consent"));
  const watchTurn = () => {
    const bar = root.querySelector(".ns-inputbar");
    const now = bar?.getAttribute("data-turn-active") ?? null;
    if (now === turnActive) return;
    if (now === "true") before = new Set(replyBubbles());
    if (turnActive === "true" && now === "false") {
      const reply = replyBubbles()
        .filter((b) => !before.has(b))
        .map((b) => (b.textContent ?? "").trim())
        .filter(Boolean)
        .join(" ");
      if (reply) announce(`${labels.assistant} ${reply}`);
    }
    turnActive = now;
  };

  const inspectorState = { opener: /** @type {HTMLElement | null} */ (null) };
  const fixAll = () => {
    labelInput(root, labels);
    linkHints(root);
    agentCards(root, labels);
    groupCheckboxes(root);
    inspector(root, labels, inspectorState);
    watchTurn();
  };

  // 9. When a chat form or choice disables the control that had focus, focus would
  // fall to the page body. Move it to the message box instead.
  /** @type {Element | null} */
  let lastInMessages = null;
  const onFocusIn = (/** @type {FocusEvent} */ event) => {
    const target = /** @type {Element | null} */ (event.target);
    lastInMessages = target?.closest?.("#ns-msgs") ? target : null;
  };
  const rescueFocus = () => {
    const active = doc.activeElement;
    const lost = !active || active === doc.body || (active instanceof HTMLButtonElement && active.disabled) || (active instanceof HTMLInputElement && active.disabled);
    if (lost && lastInMessages && root.contains(lastInMessages)) {
      lastInMessages = null;
      /** @type {HTMLElement | null} */ (root.querySelector("#ns-input"))?.focus();
    }
  };

  // Escape closes the inspector, and Tab stays inside it while it is open.
  const onKeyDown = (/** @type {KeyboardEvent} */ event) => {
    const modal = root.querySelector("#ns-modal");
    const card = root.querySelector("#ns-modal-card");
    if (!(modal instanceof HTMLElement) || modal.hidden || !(card instanceof HTMLElement)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      /** @type {HTMLElement | null} */ (card.querySelector(".ns-modal-close"))?.click();
      return;
    }
    if (event.key === "Tab") {
      const items = focusables(card);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        event.preventDefault();
        card.focus();
      } else if (event.shiftKey && (doc.activeElement === first || doc.activeElement === card)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  // 12. Deleting the setup in use also clears the key the runtime keeps for this tab
  // (upstream issue 314), then reloads, because the running engine holds it in memory.
  /** @type {string | null} */
  let deletingKey = null;
  const onDeleteCapture = (/** @type {Event} */ event) => {
    const button = /** @type {Element | null} */ (event.target)?.closest?.("#ns-delete-profile");
    if (!button) return;
    deletingKey = null;
    const select = /** @type {HTMLSelectElement | null} */ (root.querySelector("#ns-profile"));
    const id = select?.value;
    if (!id) return;
    try {
      const store = JSON.parse(view.localStorage.getItem(PROFILES_ITEM) ?? "null");
      const profile = store?.profiles?.find((/** @type {{ id: string }} */ p) => p.id === id);
      deletingKey = typeof profile?.key === "string" && profile.key ? profile.key : null;
    } catch {
      deletingKey = null;
    }
  };
  const onDeleteBubble = (/** @type {Event} */ event) => {
    const button = /** @type {Element | null} */ (event.target)?.closest?.("#ns-delete-profile");
    if (!button || !deletingKey) return;
    const key = deletingKey;
    deletingKey = null;
    const session = view.sessionStorage;
    const inUse = session.getItem("nsweb-byok-tab-key") === key || session.getItem("nsweb-byok-key") === key;
    if (!inUse) return;
    for (const item of TAB_ITEMS) session.removeItem(item);
    session.setItem(DELETED_FLAG, "1");
    (options.reload ?? (() => view.location.reload()))();
  };

  const observer = new view.MutationObserver(() => {
    fixAll();
    rescueFocus();
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "disabled", "data-turn-active", "title"] });
  root.addEventListener("focusin", onFocusIn);
  doc.addEventListener("keydown", onKeyDown, true);
  root.addEventListener("click", onDeleteCapture, true);
  root.addEventListener("click", onDeleteBubble);
  fixAll();

  return () => {
    observer.disconnect();
    root.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("keydown", onKeyDown, true);
    root.removeEventListener("click", onDeleteCapture, true);
    root.removeEventListener("click", onDeleteBubble);
  };
}
