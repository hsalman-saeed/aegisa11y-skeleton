/**
 * The response headers the Workbench build writes to dist/_headers for
 * static hosts. Kept as plain functions so a unit test can check them.
 *
 * - /sandbox.html keeps its own policy, unchanged, with connect-src 'none'.
 * - Only the six public agent files get Access-Control-Allow-Origin: *.
 * - The action bridge gets a locked policy and no framing restriction,
 *   because other agent sites load it in a hidden frame. It gets no CORS
 *   header: callers frame it, they never fetch it.
 * - The runtime's sandbox worker gets the policy its runtime asks for.
 */

export const sandboxCsp = (origin: string): string =>
  `default-src 'none'; script-src ${origin} 'unsafe-eval'; style-src 'unsafe-inline' ${origin}; img-src data: blob:; font-src 'none'; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`;

export const NETWORK_FILE = "/workbench_assistant.network.json";

/** The public agent files other sites and tools read. Nothing else gets a CORS header. */
export const AGENT_PUBLIC_FILES = [
  "/agent-manifest.json",
  NETWORK_FILE,
  "/links.json",
  "/agent-mcp.json",
  "/.well-known/nsdeploy.json",
  "/.well-known/nsdeploy-agent.json",
] as const;

export const BRIDGE_CSP =
  "default-src 'none'; script-src 'self'; connect-src 'self'; img-src data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'";

export const RUNTIME_WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

export const headersFile = (origin: string): string =>
  [
    "/sandbox.html",
    `  Content-Security-Policy: ${sandboxCsp(origin)}`,
    "  X-Content-Type-Options: nosniff",
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: no-referrer",
    ...AGENT_PUBLIC_FILES.flatMap((file) => [file, "  Access-Control-Allow-Origin: *"]),
    "/bridge/*",
    `  Content-Security-Policy: ${BRIDGE_CSP}`,
    "/runtime/sandbox-worker.js",
    `  Content-Security-Policy: ${RUNTIME_WORKER_CSP}`,
    "",
  ].join("\n");
