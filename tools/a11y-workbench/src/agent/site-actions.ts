/**
 * Built as /site-actions.js, the module agent-manifest.json names in
 * actions.module. The browser agent runtime imports it and calls
 * registerActions. Every action goes through the page API the Workbench
 * page registers on window while it is mounted.
 */
import { buildActions, registerAll, type ActionRegistry } from "./actions";
import { auditSnippet } from "./snippet-audit";

export const registerActions = (registry: ActionRegistry): void =>
  registerAll(
    registry,
    buildActions(() => (typeof window === "undefined" ? undefined : window.AegisWorkbenchPage), auditSnippet),
  );
