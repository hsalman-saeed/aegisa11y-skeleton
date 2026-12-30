// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { OPENROUTER_FILLED_MODEL, keepSiteModel } from "./site";

/** A stand-in for the runtime's settings form and its key listener (runtime/ui.js). */
const PROVIDER_MODELS: Readonly<Record<string, string>> = {
  "sk-or-": OPENROUTER_FILLED_MODEL,
  "otk_": "alibaba/qwen3.8-flash",
  "sk-proj-": "gpt-5.5",
  "sk-ant-": "claude-sonnet-4-6",
  "gsk_": "openai/gpt-oss-120b",
  "AIza": "models/gemini-3.8-flash",
  "AQ.": "models/gemini-3.8-flash",
};

let key: HTMLInputElement;
let model: HTMLInputElement;

const type = (value: string): void => {
  key.value = value;
  key.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeEach(() => {
  document.body.innerHTML = '<div id="agent-app"><input id="ns-key"><input id="ns-model"></div>';
  key = document.getElementById("ns-key") as HTMLInputElement;
  model = document.getElementById("ns-model") as HTMLInputElement;
  // The runtime registers its listener first, when it mounts the form.
  let provider = "";
  key.addEventListener("input", () => {
    const prefix = Object.keys(PROVIDER_MODELS).find((p) => key.value.trim().startsWith(p)) ?? "";
    if (prefix && prefix !== provider) model.value = PROVIDER_MODELS[prefix] ?? "";
    provider = prefix;
  });
  keepSiteModel(document.getElementById("agent-app") as HTMLElement);
});

describe("keeping the site's model", () => {
  it("empties the model the runtime fills in for a pasted OpenRouter key", () => {
    type("sk-or-v1-test-not-a-real-key");
    expect(model.value).toBe("");
  });

  it("keeps the OpenRouter default when the visitor had already chosen it", () => {
    model.value = OPENROUTER_FILLED_MODEL;
    type("sk-or-v1-test-not-a-real-key");
    expect(model.value).toBe(OPENROUTER_FILLED_MODEL);
  });

  it("keeps a model the visitor types after pasting the key", () => {
    type("sk-or-v1-test-not-a-real-key");
    model.value = OPENROUTER_FILLED_MODEL;
    model.dispatchEvent(new Event("input", { bubbles: true }));
    type("sk-or-v1-test-not-a-real-key2");
    expect(model.value).toBe(OPENROUTER_FILLED_MODEL);
  });

  it("leaves every other provider's model alone", () => {
    for (const prefix of ["otk_", "sk-proj-", "sk-ant-", "gsk_", "AIza", "AQ."]) {
      model.value = "";
      type(`${prefix}test-not-a-real-key`);
      expect(model.value, prefix).toBe(PROVIDER_MODELS[prefix]);
    }
  });
});
