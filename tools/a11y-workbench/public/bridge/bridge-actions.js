// The actions this site shares with other agent sites through its action bridge.
// The bridge page loads this module in a hidden frame on this site's origin. The
// code lives in src/agent/bridge-actions.ts and is built to /agent/bridge-audit.js.
// It shares one read, the HTML snippet audit, and nothing else.
export { registerActions } from "../agent/bridge-audit.js";
