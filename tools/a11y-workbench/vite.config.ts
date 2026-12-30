import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { bundleReport } from "../../scripts/build/bundle-report.mjs";
import { headersFile, sandboxCsp } from "./src/agent/headers.ts";

const DEV_PORT = 5175;
const PREVIEW_PORT = 4173;
const PLACEHOLDER = /__WORKBENCH_ORIGIN__/g;

/**
 * Modules the browser agent runtime loads by a fixed address, so their
 * built file names must not carry a hash: agent-manifest.json names
 * /site-actions.js, the Workbench page loads /site.js, and
 * public/bridge/bridge-actions.js re-exports /agent/bridge-audit.js.
 */
const FIXED_ENTRIES: Readonly<Record<string, string>> = {
  "site-actions": "src/agent/site-actions.ts",
  site: "src/agent/site.ts",
  "agent/bridge-audit": "src/agent/bridge-actions.ts",
};

/** Used when no origin is set. Every other deployment, and every local test build, must set its own. */
const DEFAULT_PUBLIC_ORIGIN = "https://aegisa11y-workbench.pages.dev";

/**
 * The origin the Workbench is served from, written into the sandbox page's
 * policy and dist/_headers. WORKBENCH_PUBLIC_ORIGIN wins; WORKBENCH_ORIGIN is
 * still read so existing build commands keep working.
 */
const buildOrigin = (): string => {
  const name = process.env["WORKBENCH_PUBLIC_ORIGIN"]?.trim() ? "WORKBENCH_PUBLIC_ORIGIN" : "WORKBENCH_ORIGIN";
  const value = process.env[name]?.trim() || DEFAULT_PUBLIC_ORIGIN;
  const url = new URL(value);
  if (url.origin !== value.replace(/\/$/, "")) throw new Error(`${name} must be an origin such as https://workbench.example`);
  return url.origin;
};

/**
 * Serves and builds the sandbox page with the Workbench origin in its
 * content security policy, and writes the response headers for static
 * hosts that read a _headers file (see src/agent/headers.ts).
 */
function sandboxPage(): Plugin {
  let outDir = "dist";
  let root = process.cwd();
  return {
    name: "aegis-sandbox-page",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== "/sandbox.html") return next();
        const origin = `http://localhost:${DEV_PORT}`;
        const html = readFileSync(path.join(root, "public", "sandbox.html"), "utf8").replace(PLACEHOLDER, origin);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Content-Security-Policy", sandboxCsp(origin));
        res.end(html);
      });
    },
    closeBundle() {
      const origin = buildOrigin();
      // Printed on every build, so a build for the wrong host is visible at once.
      console.log(`Workbench public origin in the sandbox policy and _headers: ${origin}`);
      const file = path.join(outDir, "sandbox.html");
      writeFileSync(file, readFileSync(file, "utf8").replace(PLACEHOLDER, origin));
      writeFileSync(path.join(outDir, "_headers"), headersFile(origin));
    },
  };
}

/** In development, serves each fixed entry's source at the address the built file will have. */
function fixedEntriesInDev(): Plugin {
  const routes = new Map(Object.entries(FIXED_ENTRIES).map(([name, source]) => [`/${name}.js`, `/${source}`]));
  return {
    name: "aegis-fixed-entries-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [pathname, query] = (req.url ?? "").split("?");
        const target = pathname ? routes.get(pathname) : undefined;
        if (target) req.url = query ? `${target}?${query}` : target;
        next();
      });
    },
  };
}

/** Static build of the Workbench developer tool. The sandbox runtime is built first by vite.sandbox.config.ts. */
export default defineConfig({
  plugins: [react(), bundleReport(), sandboxPage(), fixedEntriesInDev()],
  server: { port: DEV_PORT, strictPort: true },
  preview: { port: PREVIEW_PORT, strictPort: true },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        index: path.resolve(import.meta.dirname, "index.html"),
        ...Object.fromEntries(Object.entries(FIXED_ENTRIES).map(([name, source]) => [name, path.resolve(import.meta.dirname, source)])),
      },
      preserveEntrySignatures: "exports-only",
      output: {
        entryFileNames: (chunk) => (chunk.name in FIXED_ENTRIES ? `${chunk.name}.js` : "assets/[name]-[hash].js"),
      },
    },
  },
});
