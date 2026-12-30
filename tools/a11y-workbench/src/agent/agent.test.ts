import { readFileSync } from "node:fs";
import { AGENT_PAGE_MISSING, AUTOMATION_CEILING } from "@aegis/a11y-core";
import { describe, expect, it, vi } from "vitest";
import { runChecks } from "../checks/checks";
import { auditAction, buildActions, type ActionDefinition } from "./actions";
import { AGENT_PUBLIC_FILES, headersFile, sandboxCsp } from "./headers";
import type { AgentResult, WorkbenchPageApi } from "./page-api";
import { createPageApi, type PageOperations, type PageSnapshot } from "./page-bridge";

const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), "utf8");
const manifest = JSON.parse(read("../../public/agent-manifest.json")) as { actions: { agentTools: string[] } };
const network = JSON.parse(read("../../public/workbench_assistant.network.json")) as { tools: { name: string; tools?: string[] }[] };

/** The vendored runtime's own schema checker, so every schema is one the runtime accepts. */
const runtimeActions = (await import(new URL("../../public/runtime/actions.js", import.meta.url).href)) as {
  checkSchema: (schema: unknown) => void;
};

const noAudit = async (): Promise<AgentResult> => ({ ok: true, coverageNote: AUTOMATION_CEILING });

const emptySnapshot = (): PageSnapshot => ({
  tsx: "",
  css: "",
  checks: null,
  checksRunning: false,
  draft: null,
  advisorRunning: false,
  layer4: null,
  layer4Running: false,
  editing: false,
  decided: false,
  rule: "",
  previewId: null,
});

const neverOps: PageOperations = {
  startAgentDraft: () => Promise.reject(new Error("should not draft")),
  accept: () => Promise.reject(new Error("should not accept")),
};

describe("website actions", () => {
  const actions = buildActions(() => undefined, noAudit);

  it("match the manifest's agentTools and the network's tool list exactly", () => {
    const names = actions.map((a) => a.name);
    expect(names).toEqual(manifest.actions.agentTools);
    const front = network.tools.find((t) => t.name === "accessibility_assistant");
    expect(front?.tools).toEqual(names.map((n) => `website_${n}`));
  });

  it("use only schema keywords the vendored runtime accepts", () => {
    for (const action of actions) expect(() => runtimeActions.checkSchema(action.inputSchema), action.name).not.toThrow();
  });

  it("mark only accept_patch irreversible and only apply_patch_preview as a write", () => {
    const effects = Object.fromEntries(actions.map((a) => [a.name, a.effect]));
    expect(effects).toEqual({
      get_workbench_state: "read",
      run_drift_scan: "read",
      check_render_safety: "read",
      list_findings: "read",
      apply_patch_preview: "write",
      accept_patch: "irreversible",
      audit_html_snippet: "read",
    });
  });

  it("refuse with the coverage note when the Workbench page is not mounted", async () => {
    for (const action of actions.filter((a) => a.name !== "audit_html_snippet")) {
      const result = await action.execute({ previewId: "0".repeat(16), rule: "x", edits: [] });
      expect(result).toEqual({ ok: false, reason: AGENT_PAGE_MISSING, coverageNote: AUTOMATION_CEILING });
    }
  });

  it("share exactly one read with every origin through the bridge", () => {
    const shared: ActionDefinition = auditAction(noAudit, true);
    expect(shared).toMatchObject({ name: "audit_html_snippet", effect: "read", availability: "bridge", callerOrigins: ["*"] });
    expect(actions.every((a) => a.availability === undefined && a.callerOrigins === undefined)).toBe(true);
  });
});

describe("page API", () => {
  it("answers every read on an empty editor with ok true and the coverage note", () => {
    const api = createPageApi(emptySnapshot, neverOps);
    for (const result of [api.getState(), api.runDriftScan(), api.checkRenderSafety(), api.listFindings()]) {
      expect(result.ok).toBe(true);
      expect(result.coverageNote).toBe(AUTOMATION_CEILING);
    }
  });

  it("runs the shared drift engine on the editor's code", () => {
    const api = createPageApi(() => ({ ...emptySnapshot(), tsx: '<input name="q" />' }), neverOps);
    const result = api.runDriftScan();
    expect(result.ok).toBe(true);
    expect((result["findings"] as { rule: string }[]).map((f) => f.rule)).toContain("raw-form-control");
  });

  it("drafts nothing when an edit does not match the code", async () => {
    const api = createPageApi(() => ({ ...emptySnapshot(), tsx: "<p>Hi</p>" }), neverOps);
    const result = await api.applyPatchPreview({ rule: "raw-form-control", edits: [{ file: "tsx", find: "missing", replace: "x" }] });
    expect(result).toMatchObject({ ok: false, coverageNote: AUTOMATION_CEILING });
    expect(String(result.reason)).toMatch(/^Nothing was drafted/);
  });

  it("refuses accept without a draft, and with a changed preview ID", async () => {
    const accept = vi.fn<PageOperations["accept"]>();
    const api = createPageApi(emptySnapshot, { ...neverOps, accept });
    expect(api.checkAccept({ previewId: "0".repeat(16) }).ok).toBe(false);
    const original = { tsx: "<p>Hi</p>", css: "" };
    const report = await runChecks(original.tsx, original.css, null);
    const locked = createPageApi(
      () => ({
        ...emptySnapshot(),
        tsx: original.tsx,
        draft: { candidate: { status: "UNVERIFIED", patch: [], explanation: "", wcagCriteria: [], limitations: "" }, runKind: "agent" },
        layer4: { ...report, patchApplied: true, patchedTsx: original.tsx, patchedCss: "", veto: { canary: false, externalUrl: false, scriptConstruct: false }, acceptAllowed: true, vetoReasons: [] },
        rule: "raw-form-control",
        previewId: "a".repeat(16),
      }),
      { ...neverOps, accept },
    );
    expect(locked.checkAccept({ previewId: "b".repeat(16) }).ok).toBe(false);
    expect((await locked.acceptPatch({ previewId: "b".repeat(16) })).ok).toBe(false);
    expect(accept).not.toHaveBeenCalled();
    expect(locked.checkAccept({ previewId: "a".repeat(16) }).ok).toBe(true);
  });
});

describe("_headers", () => {
  const text = headersFile("https://workbench.example");
  const blocks = new Map<string, string[]>();
  let current = "";
  for (const line of text.split("\n").filter(Boolean)) {
    if (!line.startsWith(" ")) {
      current = line;
      blocks.set(current, []);
    } else blocks.get(current)?.push(line.trim());
  }

  it("keeps the sandbox block with connect-src 'none' first and unchanged", () => {
    expect(text.startsWith(`/sandbox.html\n  Content-Security-Policy: ${sandboxCsp("https://workbench.example")}\n  X-Content-Type-Options: nosniff\n/*\n`)).toBe(true);
    expect(sandboxCsp("https://workbench.example")).toContain("connect-src 'none'");
  });

  it("allows every origin only on the six public agent files", () => {
    const withCors = [...blocks].filter(([, lines]) => lines.includes("Access-Control-Allow-Origin: *")).map(([path]) => path);
    expect(withCors).toEqual([...AGENT_PUBLIC_FILES]);
    expect(withCors).toHaveLength(6);
  });

  it("locks the bridge without blocking framing", () => {
    expect(blocks.get("/bridge/*")).toEqual([expect.stringMatching(/^Content-Security-Policy: default-src 'none'; script-src 'self';/)]);
    expect(text).not.toMatch(/X-Frame-Options|frame-ancestors/);
  });
});
