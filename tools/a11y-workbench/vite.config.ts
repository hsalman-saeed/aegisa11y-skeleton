import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { bundleReport } from "../../scripts/build/bundle-report.mjs";

const DEV_PORT = 5175;
const PREVIEW_PORT = 4173;
const PLACEHOLDER = /__WORKBENCH_ORIGIN__/g;

/** The deployed Workbench origin, set at build time. Defaults to the local preview server. */
const buildOrigin = (): string => {
  const value = process.env["WORKBENCH_ORIGIN"]?.trim();
  if (!value) return `http://localhost:${PREVIEW_PORT}`;
  const url = new URL(value);
  if (url.origin !== value.replace(/\/$/, "")) throw new Error("WORKBENCH_ORIGIN must be an origin such as https://workbench.example");
  return url.origin;
};

const sandboxCsp = (origin: string): string =>
  `default-src 'none'; script-src ${origin} 'unsafe-eval'; style-src 'unsafe-inline' ${origin}; img-src data: blob:; font-src 'none'; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'`;

/**
 * Serves and builds the sandbox page with the Workbench origin in its
 * content security policy, and writes the same policy as a response
 * header for static hosts that read a _headers file.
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
      const file = path.join(outDir, "sandbox.html");
      writeFileSync(file, readFileSync(file, "utf8").replace(PLACEHOLDER, origin));
      const headers = [
        "/sandbox.html",
        `  Content-Security-Policy: ${sandboxCsp(origin)}`,
        "  X-Content-Type-Options: nosniff",
        "/*",
        "  X-Content-Type-Options: nosniff",
        "  Referrer-Policy: no-referrer",
        "",
      ].join("\n");
      writeFileSync(path.join(outDir, "_headers"), headers);
    },
  };
}

/** Static build of the Workbench developer tool. The sandbox runtime is built first by vite.sandbox.config.ts. */
export default defineConfig({
  plugins: [react(), bundleReport(), sandboxPage()],
  server: { port: DEV_PORT, strictPort: true },
  preview: { port: PREVIEW_PORT, strictPort: true },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
});
