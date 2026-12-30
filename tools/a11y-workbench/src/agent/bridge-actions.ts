/**
 * Built as /agent/bridge-audit.js and re-exported by
 * public/bridge/bridge-actions.js, the module the action bridge loads in a
 * hidden frame on this site's origin when another agent site calls this
 * network. It shares exactly one read, the HTML snippet audit, with every
 * origin. It reads no Workbench state, and no write or irreversible action
 * is ever shared.
 */
import { auditAction, registerAll, type ActionRegistry } from "./actions";
import { auditSnippet } from "./snippet-audit";

export const registerActions = (registry: ActionRegistry): void => registerAll(registry, [auditAction(auditSnippet, true)]);
