// @vitest-environment jsdom
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AGENT_CHAT_LABELS } from "@aegis/a11y-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface ChatA11y {
  applyChatA11y: (root: HTMLElement, options?: { labels?: Record<string, string>; reload?: () => void }) => () => void;
  plainName: (text: string) => string;
  TAB_ITEMS: string[];
  PROFILES_ITEM: string;
  DELETED_FLAG: string;
}
// jsdom gives import.meta.url an http scheme, so the file is found from the repository root.
const mod = (await import(pathToFileURL(path.resolve("tools/a11y-workbench/public/agent/chat-a11y.js")).href)) as ChatA11y;

/** The parts of the runtime's panel (runtime/ui.js) the layer works on. */
const RUNTIME_PANEL = `
  <div class="ns-settings-body">
    <label><span>Saved setup</span><select id="ns-profile"><option value="">Custom / unsaved</option><option value="p1">mine</option></select></label>
    <label><span>Model</span><input id="ns-model"><div class="ns-hint">Uses this site's model</div></label>
    <button id="ns-delete-profile">Delete setup</button>
    <div id="ns-profile-hint" class="ns-hint"></div>
  </div>
  <div id="ns-anodes"><div class="ns-anode idle"><span class="ns-aicon">A</span><div class="ns-ameta"><div class="ns-aname">assistant</div></div><span class="ns-adot" title="idle"></span></div></div>
  <div class="ns-modal" id="ns-modal" hidden><div class="ns-modal-card" id="ns-modal-card"></div></div>
  <div class="ns-msgs" id="ns-msgs"><div class="ns-msg bot">Welcome</div></div>
  <div class="ns-inputbar" data-turn-active="false"><input id="ns-input" class="ns-input" placeholder="Type a request…"><button id="ns-send">Send</button></div>`;

const flush = () => new Promise((resolve) => setTimeout(resolve, 80));

let root: HTMLElement;
let dispose: () => void;
let reload: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  document.body.innerHTML = `<div id="agent-app">${RUNTIME_PANEL}</div>`;
  root = document.getElementById("agent-app") as HTMLElement;
  reload = vi.fn<() => void>();
  dispose = mod.applyChatA11y(root, { labels: { ...AGENT_CHAT_LABELS }, reload });
});
afterEach(() => {
  dispose();
  sessionStorage.clear();
  localStorage.clear();
});

describe("chat accessibility layer", () => {
  it("gives the message box one visible label, also after the runtime re-renders it", async () => {
    const input = root.querySelector<HTMLInputElement>("#ns-input");
    expect(input?.labels?.[0]?.textContent).toBe(AGENT_CHAT_LABELS.input);
    const bar = root.querySelector(".ns-inputbar") as HTMLElement;
    bar.innerHTML = '<input id="ns-input" class="ns-input"><button id="ns-send">Send</button>';
    await flush();
    const again = root.querySelector<HTMLInputElement>("#ns-input");
    expect(again?.labels).toHaveLength(1);
  });

  it("links each settings hint to its field and makes the settings message a status", () => {
    const model = root.querySelector("#ns-model") as HTMLElement;
    const hintId = model.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(hintId)?.textContent).toBe("Uses this site's model");
    expect(root.querySelector("#ns-profile-hint")?.getAttribute("role")).toBe("status");
  });

  it("makes agent cards keyboard buttons that say their state in text", () => {
    const card = root.querySelector(".ns-anode") as HTMLElement;
    const opened = vi.fn();
    card.addEventListener("click", opened);
    expect(card.getAttribute("role")).toBe("button");
    expect(card.tabIndex).toBe(0);
    expect(card.textContent).toContain("State: idle.");
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    card.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it("turns the agent inspector into a named modal dialog with focus in and back", async () => {
    const card = root.querySelector(".ns-anode") as HTMLElement;
    card.focus();
    const modal = root.querySelector("#ns-modal") as HTMLElement;
    const dialog = root.querySelector("#ns-modal-card") as HTMLElement;
    dialog.innerHTML = '<button class="ns-modal-close" title="Close">×</button><h4>assistant</h4>';
    dialog.querySelector(".ns-modal-close")?.addEventListener("click", () => {
      modal.hidden = true;
    });
    modal.hidden = false;
    await flush();
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById(dialog.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("assistant");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Close");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flush();
    expect(modal.hidden).toBe(true);
    expect(document.activeElement).toBe(card);
  });

  it("announces the reply added during a turn once the turn ends", async () => {
    const bar = root.querySelector(".ns-inputbar") as HTMLElement;
    const msgs = root.querySelector("#ns-msgs") as HTMLElement;
    bar.setAttribute("data-turn-active", "true");
    await flush();
    const reply = document.createElement("div");
    reply.className = "ns-msg bot";
    reply.textContent = "Two findings.";
    msgs.append(reply);
    bar.setAttribute("data-turn-active", "false");
    await flush();
    await flush();
    const announcer = root.querySelector<HTMLElement>("[data-chat-a11y-announcer]");
    expect(announcer?.textContent).toBe("Assistant: Two findings.");
    // Not a second visible copy of the reply: hidden by opacity, still read by screen readers.
    expect(announcer?.style.opacity).toBe("0");
    expect(announcer?.getAttribute("role")).toBe("status");
  });

  it("moves focus to the message box when a chat form disables the focused control", async () => {
    const msgs = root.querySelector("#ns-msgs") as HTMLElement;
    msgs.insertAdjacentHTML("beforeend", '<div class="ns-msg bot"><button id="choice">One</button></div>');
    const choice = document.getElementById("choice") as HTMLButtonElement;
    choice.focus();
    choice.disabled = true;
    choice.blur();
    await flush();
    expect(document.activeElement?.id).toBe("ns-input");
  });

  it("clears this tab's copy of a deleted setup's key and reloads", () => {
    localStorage.setItem(mod.PROFILES_ITEM, JSON.stringify({ profiles: [{ id: "p1", key: "sk-test-not-a-real-key" }] }));
    for (const item of mod.TAB_ITEMS) sessionStorage.setItem(item, item.endsWith("key") ? "sk-test-not-a-real-key" : "");
    (root.querySelector("#ns-profile") as HTMLSelectElement).value = "p1";
    (root.querySelector("#ns-delete-profile") as HTMLButtonElement).click();
    for (const item of mod.TAB_ITEMS) expect(sessionStorage.getItem(item)).toBeNull();
    expect(sessionStorage.getItem(mod.DELETED_FLAG)).toBe("1");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("leaves the tab alone when the deleted setup is not the one in use", () => {
    localStorage.setItem(mod.PROFILES_ITEM, JSON.stringify({ profiles: [{ id: "p1", key: "sk-test-other-key" }] }));
    sessionStorage.setItem("nsweb-byok-tab-key", "sk-test-in-use-key");
    (root.querySelector("#ns-profile") as HTMLSelectElement).value = "p1";
    (root.querySelector("#ns-delete-profile") as HTMLButtonElement).click();
    expect(sessionStorage.getItem("nsweb-byok-tab-key")).toBe("sk-test-in-use-key");
    expect(reload).not.toHaveBeenCalled();
  });

  it("strips a leading symbol from a card name", () => {
    expect(mod.plainName("🔗 Contact Partner Example on your behalf?")).toBe("Contact Partner Example on your behalf?");
  });
});
