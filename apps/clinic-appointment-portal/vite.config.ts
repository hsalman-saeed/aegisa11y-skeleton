import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { bundleReport } from "../../scripts/build/bundle-report.mjs";

/** Static build of the clinic portal. No server, no network calls at runtime. */
export default defineConfig({
  plugins: [react(), bundleReport()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    // axe-core (about 660 kB) loads only inside the lazy developer chunk.
    chunkSizeWarningLimit: 700,
  },
});
