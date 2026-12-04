/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { PRESETS } from "../fixtures/index.ts";

const BIN = path.resolve("packages/drift-engine/bin/aegis-drift.mjs");
const run = (args: string[], cwd = process.cwd()) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: "utf8" });

const workspace = mkdtempSync(path.join(tmpdir(), "aegis-drift-"));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

const writeApp = (files: Record<string, string>): void => {
  for (const [name, code] of Object.entries(files)) {
    const full = path.join(workspace, "apps", "demo", "src", name);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, code);
  }
};

describe("aegis-drift command line", () => {
  it("exits 0 on the real applications and prints valid sorted JSON", () => {
    const result = run(["apps", "--format", "json", "--generated-at", "2026-12-05T00:00:00.000Z"]);
    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout) as { findings: unknown[]; scanned: number; generatedAt: string };
    expect(report.findings).toEqual([]);
    expect(report.scanned).toBeGreaterThan(20);
    expect(report.generatedAt).toBe("2026-12-05T00:00:00.000Z");
  });

  it("gives byte-identical JSON on repeated runs", () => {
    writeApp(Object.fromEntries(PRESETS.map((p, i) => [`preset${i}.tsx`, p.code])));
    const args = ["apps", "--format", "json", "--generated-at", "2026-12-05T00:00:00.000Z", "--allowlist", path.join(workspace, "none.json")];
    writeFileSync(path.join(workspace, "none.json"), "[]");
    const a = run(args, workspace);
    const b = run(args, workspace);
    expect(a.stdout).toBe(b.stdout);
    expect(a.status).toBe(1);
  });

  it("exits 1 on regressions and reports repository-relative paths", () => {
    writeApp({ "bad.tsx": PRESETS[0]?.code ?? "" });
    const result = run(["apps", "--format", "json"], workspace);
    expect(result.status).toBe(1);
    const report = JSON.parse(result.stdout) as { findings: { path: string; rule: string; line: number; app: string }[] };
    const bad = report.findings.filter((f) => f.path === "apps/demo/src/bad.tsx");
    expect(bad.map((f) => `${f.rule}@${f.line}`)).toEqual(["raw-form-control@7"]);
    expect(bad[0]?.app).toBe("demo");
  });

  it("honours an allowlist and rejects an invalid one with exit 2", () => {
    const only = mkdtempSync(path.join(tmpdir(), "aegis-drift-allow-"));
    try {
      const file = path.join(only, "apps", "demo", "src", "a.css");
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, ".a {\n  color: #123456;\n}\n");
      expect(run(["apps"], only).status).toBe(1);
      writeFileSync(
        path.join(only, "drift-allowlist.json"),
        JSON.stringify({ entries: [{ rule: "color-literal", path: "apps/demo/src/a.css", line: 2, reason: "Approved brand colour for the test" }] }),
      );
      const allowed = run(["apps"], only);
      expect(allowed.status).toBe(0);
      writeFileSync(path.join(only, "drift-allowlist.json"), JSON.stringify([{ rule: "color-literal", path: "apps/demo/src/a.css", line: 2 }]));
      const invalid = run(["apps"], only);
      expect(invalid.status).toBe(2);
      expect(invalid.stderr).toContain("invalid allowlist");
    } finally {
      rmSync(only, { recursive: true, force: true });
    }
  });

  it("text format names the file, line and rule", () => {
    const result = run(["apps", "--format", "text"], workspace);
    expect(result.stdout).toMatch(/apps\/demo\/src\/bad\.tsx:7:\d+ blocking raw-form-control/);
  });

  it("rejects an unknown format with exit 2", () => {
    expect(run(["apps", "--format", "xml"]).status).toBe(2);
  });
});
