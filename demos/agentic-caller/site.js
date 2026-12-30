// Mounts the assistant on the demo page, adds the chat accessibility layer, and names the
// partner consent card for screen readers. Adapted from the site.js template of the
// agentify-website skill (Apache-2.0). This site has no irreversible action, so it adds
// no confirmation dialog of its own.
const STATUS = {
  needsKey: "The assistant needs your AI provider key. Add it in AI model settings below.",
  ready: "Assistant connected to this page.",
  failed: "The assistant could not load. You can still read the page.",
};
const GREETING = "I can tell you what is on this page, and ask the AegisA11y Workbench to check our signup card for accessibility problems. I ask you first before I contact it.";
const LABELS = { input: "Message to the library desk assistant" };
let defaultConsent = null;
let plainName = (text) => text;
/** The model the runtime puts in the settings form when an OpenRouter key is pasted (runtime/openrouter-connect.js). */
const OPENROUTER_KEY_PREFIX = "sk-or-";
const OPENROUTER_FILLED_MODEL = "google/gemma-4-31b-it:free";

/**
 * Keeps the site's published model for pasted OpenRouter keys. Pasting a key that starts
 * with "sk-or-" makes the runtime fill the Model field with its own OpenRouter default,
 * which would replace the network's model_name. Only in that case, and only when the
 * field did not already hold that model, the field is emptied again, which means "use
 * this site's model". A model the visitor types or picks, and every other provider's
 * key, are left alone.
 *
 * :param root: The assistant's mount.
 */
const keepSiteModel = (root) => {
  const key = root.querySelector("#ns-key");
  const model = root.querySelector("#ns-model");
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

/** Put focus back in the chat when a card left it on the page body. */
const keepFocusInChat = () => {
  if (document.activeElement === document.body || document.activeElement === null) {
    document.querySelector("#ns-input")?.focus();
  }
};

/**
 * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
 * Names the card after its title and focuses it, then puts focus back in the chat.
 *
 * :param info: What the card shows, such as the partner's label and host and the request.
 * :return: The card's answer, unchanged.
 */
const consent = async (info) => {
  const answer = defaultConsent(info);
  const cards = document.querySelectorAll("#ns-msgs .ns-consent");
  const card = cards[cards.length - 1];
  const title = card ? card.querySelector(".ns-consent-title") : null;
  if (card && title) {
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", plainName(title.textContent || ""));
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

/** Boot the runtime, then the accessibility layer. The page still works when either fails. */
const start = async () => {
  const status = document.querySelector("#assistant-status");
  const app = document.querySelector("#agent-app");
  const base = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot(app, { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
    keepSiteModel(app);
    try {
      const layer = await import("./agent/chat-a11y.js");
      layer.applyChatA11y(app, { labels: LABELS });
      plainName = layer.plainName;
    } catch (error) {
      console.error("The chat accessibility layer could not load", error);
    }
    defaultConsent = booted.engine.onConsent;
    booted.engine.onConsent = consent;
    const engine = booted.engine;
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey ? STATUS.needsKey : STATUS.ready;
    if (!needsKey) {
      const first = document.querySelector("#ns-msgs .ns-msg.bot");
      if (first) first.textContent = GREETING;
    }
  } catch (error) {
    status.textContent = STATUS.failed;
    console.error("Assistant startup failed", error);
  }
};

if (typeof window !== "undefined") {
  await start();
}
