/**
 * Vite plugin that writes dist/bundle-report.json: every output chunk with
 * the source modules it contains and its static and dynamic imports.
 * scripts/scan/portal-bundles.mjs reads it to prove which code loads eagerly.
 */
import path from "node:path";

const toRepoPath = (id, root) => {
  const clean = id.replace(/\0/g, "").split("?")[0] ?? id;
  const relative = path.relative(root, clean).split(path.sep).join("/");
  return relative.startsWith("..") ? clean.split(path.sep).join("/") : relative;
};

export function bundleReport() {
  let repoRoot = process.cwd();
  return {
    name: "aegis-bundle-report",
    apply: "build",
    configResolved(config) {
      repoRoot = path.resolve(config.root, "..", "..");
    },
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle)
        .filter((item) => item.type === "chunk")
        .map((chunk) => ({
          fileName: chunk.fileName,
          isEntry: chunk.isEntry,
          isDynamicEntry: chunk.isDynamicEntry,
          imports: [...chunk.imports].sort(),
          dynamicImports: [...chunk.dynamicImports].sort(),
          modules: [...(chunk.moduleIds ?? Object.keys(chunk.modules ?? {}))].map((id) => toRepoPath(id, repoRoot)).sort(),
          bytes: Buffer.byteLength(chunk.code, "utf8"),
        }))
        .sort((a, b) => a.fileName.localeCompare(b.fileName));
      const assets = Object.values(bundle)
        .filter((item) => item.type === "asset")
        .map((asset) => ({ fileName: asset.fileName, bytes: typeof asset.source === "string" ? Buffer.byteLength(asset.source) : asset.source.length }))
        .sort((a, b) => a.fileName.localeCompare(b.fileName));
      this.emitFile({
        type: "asset",
        fileName: "bundle-report.json",
        source: `${JSON.stringify({ chunks, assets }, null, 2)}\n`,
      });
    },
  };
}
