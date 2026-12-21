import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OUTPUT, buildManifest, serialise } from "./architecture-manifest.mjs";

describe("architecture manifest", () => {
  const manifest = buildManifest(process.cwd());

  it("lists all six workspaces from their package files", () => {
    expect(manifest.workspaces.map((w) => w.path)).toEqual([
      "apps/civic-intake-portal",
      "apps/clinic-appointment-portal",
      "packages/a11y-core",
      "packages/drift-engine",
      "services/advisor-proxy",
      "tools/a11y-workbench",
    ]);
  });

  it("lists every end-to-end spec and only files that exist", () => {
    const specs = readdirSync("e2e").filter((f) => f.endsWith(".spec.ts")).map((f) => `e2e/${f}`);
    expect(manifest.suites.filter((s) => s.kind === "e2e").map((s) => s.path)).toEqual(specs.sort());
    for (const suite of manifest.suites) expect(() => readFileSync(suite.path)).not.toThrow();
    for (const suite of manifest.suites.filter((s) => s.kind === "property")) expect(readFileSync(suite.path, "utf8")).toMatch(/fast-check/);
  });

  it("lists every drift rule and every safety scan", () => {
    expect(manifest.driftRules).toContain("raw-form-control");
    expect(manifest.scans.map((s) => s.label)).toContain("Generic branding");
    for (const scan of manifest.scans) expect(() => readFileSync(scan.path)).not.toThrow();
  });

  it("never lists a local IDE configuration path", () => {
    expect(JSON.stringify(manifest)).not.toMatch(/"\.[a-z]+\//);
  });

  it("matches the committed generated file", () => {
    expect(readFileSync(OUTPUT, "utf8").replace(/\r\n/g, "\n")).toBe(serialise(manifest));
  });
});
