import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OUTPUT, buildManifest, serialise } from "./kiro-manifest.mjs";

describe("Kiro manifest", () => {
  const manifest = buildManifest(process.cwd());

  it("lists every real spec, steering and hook file under .kiro", () => {
    const paths = new Set(manifest.entries.map((e) => e.path));
    for (const file of readdirSync(".kiro/steering")) expect(paths.has(`.kiro/steering/${file}`)).toBe(true);
    for (const file of readdirSync(".kiro/hooks")) expect(paths.has(`.kiro/hooks/${file}`)).toBe(true);
    for (const spec of readdirSync(".kiro/specs")) {
      for (const file of readdirSync(`.kiro/specs/${spec}`)) expect(paths.has(`.kiro/specs/${spec}/${file}`)).toBe(true);
    }
  });

  it("only lists files that exist", () => {
    for (const entry of manifest.entries) expect(() => readFileSync(entry.path)).not.toThrow();
    for (const entry of manifest.properties) expect(readFileSync(entry.path, "utf8")).toMatch(/fast-check/);
  });

  it("matches the committed generated file", () => {
    const committed = readFileSync(OUTPUT, "utf8").replace(/\r\n/g, "\n");
    expect(committed).toBe(serialise(manifest));
  });
});
