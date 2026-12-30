/**
 * The Workbench's website actions, as the browser agent runtime registers
 * them. Each one wraps a method of the page API (page-api.ts) or the snippet
 * audit, and never copies a rule. Descriptions are written for the model:
 * they say when to call the action and what it returns.
 */
import { AGENT_PAGE_MISSING, AUTOMATION_CEILING, MAX_SNIPPET_CHARS } from "@aegis/a11y-core";
import type { AcceptArgs, AgentResult, PreviewArgs, WorkbenchPageApi } from "./page-api";
import { PREVIEW_ID_LENGTH } from "./page-api";

type Schema = Record<string, unknown>;

export interface ActionDefinition {
  name: string;
  description: string;
  effect: "read" | "write" | "irreversible";
  availability?: "local-only" | "bridge";
  callerOrigins?: string[];
  inputSchema: Schema;
  execute: (args: Record<string, unknown>) => AgentResult | Promise<AgentResult>;
}

/** The runtime's registry facade, as passed to registerActions. */
export interface ActionRegistry {
  register(definition: ActionDefinition): unknown;
}

export type PageLookup = () => WorkbenchPageApi | undefined;
export type SnippetAudit = (html: string) => Promise<AgentResult>;

const NO_INPUT: Schema = { type: "object", properties: {}, additionalProperties: false };

const missing = (): AgentResult => ({ ok: false, reason: AGENT_PAGE_MISSING, coverageNote: AUTOMATION_CEILING });

const withPage =
  <T>(lookup: PageLookup, run: (page: WorkbenchPageApi, args: T) => AgentResult | Promise<AgentResult>) =>
  (args: Record<string, unknown>): AgentResult | Promise<AgentResult> => {
    const page = lookup();
    return page ? run(page, args as T) : missing();
  };

export const AUDIT_ACTION_NAME = "audit_html_snippet";

/** The snippet audit, shared by the page and, through the bridge, with other sites. */
export const auditAction = (audit: SnippetAudit, shared: boolean): ActionDefinition => ({
  name: AUDIT_ACTION_NAME,
  description:
    "Check an HTML snippet that the developer or another site sends for accessibility problems, with axe-core (WCAG 2.2 A and AA rules) and a check for inline outline overrides that hide focus. The snippet is sanitised first: scripts, event handlers, styles that load files and every address are removed, and nothing is fetched. Pass only the HTML text, never a web address. Returns the violations with their WCAG criteria, the rules that need a person to review, what was removed for safety, the limits of this check and the coverage note. It changes nothing.",
  effect: "read",
  ...(shared ? { availability: "bridge" as const, callerOrigins: ["*"] } : {}),
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["html"],
    properties: {
      html: { type: "string", minLength: 1, maxLength: MAX_SNIPPET_CHARS, description: "The HTML snippet to check, as text." },
    },
  },
  execute: (args) => audit(String(args["html"] ?? "")),
});

export const buildActions = (lookup: PageLookup, audit: SnippetAudit): ActionDefinition[] => [
  {
    name: "get_workbench_state",
    description:
      "Read the code in the Workbench editor (component TSX and optional CSS), the last check result, and the current AI draft if there is one: its kind, check result, whether Accept is allowed and its preview ID. Call it first in each turn that is about the editor's code: the developer can also change the page. It changes nothing.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: withPage(lookup, (page) => page.getState()),
  },
  {
    name: "run_drift_scan",
    description:
      "Run the shared drift engine on the code in the editor, the same engine as the command line. Returns each finding with its rule, severity, line, column, message and WCAG criteria. An empty editor returns no findings and says so. It does not change the page.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: withPage(lookup, (page) => page.runDriftScan()),
  },
  {
    name: "check_render_safety",
    description:
      "Check whether the code in the editor is safe to render in the sandboxed preview: no network calls, script injection or other blocked constructs in the TSX or CSS. Returns RENDER_SAFE or NOT_SAFE with the reasons. It does not render or change anything.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: withPage(lookup, (page) => page.checkRenderSafety()),
  },
  {
    name: "list_findings",
    description:
      "Read the findings and check result shown on the page now, and the current AI draft's deterministic check result, problems, veto reasons, whether Accept is allowed and its preview ID. Call it in the same turn before website_accept_patch. It changes nothing.",
    effect: "read",
    inputSchema: NO_INPUT,
    execute: withPage(lookup, (page) => page.listFindings()),
  },
  {
    name: "apply_patch_preview",
    description:
      "Draft a fix as exact find and replace edits on the code in the editor. Each find must appear exactly once in the current code, so read it with website_get_workbench_state first. The Workbench applies the edits to a copy, shows the draft as unverified, and runs every deterministic check on it: drift, render safety, the sandboxed axe-core and property checks, and the veto for canary markers, outside addresses and scripts. The editor's code is not changed. Returns the check result, problems, veto reasons, whether Accept is allowed and the preview ID, or ok false with the reason when nothing was drafted.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["rule", "edits"],
      properties: {
        rule: { type: "string", minLength: 1, maxLength: 80, description: "The rule of the finding this draft fixes, exactly as a finding names it." },
        explanation: { type: "string", maxLength: 600, description: "One or two plain sentences on what the edits change. No addresses." },
        edits: {
          type: "array",
          minItems: 1,
          maxItems: 10,
          description: "The edits, applied in order.",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["file", "find", "replace"],
            properties: {
              file: { type: "string", enum: ["tsx", "css"], description: "tsx for the component code, css for the styles." },
              find: { type: "string", minLength: 1, maxLength: MAX_SNIPPET_CHARS, description: "Exact text that appears once in that file." },
              replace: { type: "string", maxLength: MAX_SNIPPET_CHARS, description: "The text to put in its place." },
            },
          },
        },
      },
    },
    execute: withPage<PreviewArgs>(lookup, (page, args) => page.applyPatchPreview(args)),
  },
  {
    name: "accept_patch",
    description:
      "Record Accept for the current AI draft in this browser's audit log, after the developer confirms in a dialog. Call it only when the developer asks to accept, and in the same turn first call website_list_findings: pass its previewId, and call this only if it reports acceptAllowed true. The Workbench refuses a changed or locked draft. It never changes any file. Returns the recorded decision.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["previewId"],
      properties: {
        previewId: {
          type: "string",
          minLength: PREVIEW_ID_LENGTH,
          maxLength: PREVIEW_ID_LENGTH,
          description: "The previewId from website_list_findings in this turn.",
        },
      },
    },
    execute: withPage<AcceptArgs>(lookup, (page, args) => page.acceptPatch(args)),
  },
  auditAction(audit, false),
];

export const registerAll = (registry: ActionRegistry, definitions: readonly ActionDefinition[]): void => {
  for (const definition of definitions) registry.register(definition);
};
