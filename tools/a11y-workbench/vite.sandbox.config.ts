import { defineConfig } from "vite";

/**
 * Builds the sandbox runtime as one classic script and one stylesheet in
 * public/, so the opaque-origin frame can load them without CORS. The
 * main Workbench build then copies them into dist. Both files are build
 * output and are not committed.
 */
export default defineConfig({
  publicDir: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "public",
    emptyOutDir: false,
    sourcemap: false,
    target: "es2022",
    minify: true,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 2500,
    lib: {
      entry: "src/sandbox/frame-runtime.ts",
      formats: ["iife"],
      name: "AegisSandbox",
      fileName: () => "sandbox-runtime.js",
      cssFileName: "sandbox-runtime",
    },
  },
});
