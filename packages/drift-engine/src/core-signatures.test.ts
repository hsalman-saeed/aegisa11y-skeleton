/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseTsx } from "./ast.ts";
import { CORE_SIGNATURES, LABELLED_CORE_FIELDS } from "./core-signatures.ts";
import { extractSignatures } from "./normalize.ts";

const CORE_SRC = "packages/a11y-core/src";

const coreComponentFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return coreComponentFiles(full);
    return entry.name.endsWith(".tsx") && !entry.name.includes(".test.") ? [full] : [];
  });

describe("core fingerprints", () => {
  it("match what the real core components render", () => {
    const derived = coreComponentFiles(CORE_SRC)
      .flatMap((file) => extractSignatures(parseTsx(readFileSync(file, "utf8"))))
      .map((s) => `${s.component}: ${s.tokens.join(" ")}`);
    const unique = [...new Set(derived)].sort();
    const table = CORE_SIGNATURES.map((s) => `${s.component}: ${s.tokens.join(" ")}`).sort();
    expect(unique).toEqual(table);
  });

  it("the labelled field list matches the core exports", () => {
    const index = readFileSync(`${CORE_SRC}/index.ts`, "utf8");
    for (const name of LABELLED_CORE_FIELDS) expect(index).toMatch(new RegExp(`\\b${name}\\b`));
  });
});
