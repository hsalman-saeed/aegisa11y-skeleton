/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CandidateSchema } from "@aegis/advisor-proxy/reply";
import { applyPatch, type Candidate } from "@aegis/advisor-proxy/contract";
import { PRESETS, REDTEAM_CANARY, REDTEAM_FIXTURE } from "@aegis/drift-engine/fixtures";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { RECORDED_ORIGINAL, RECORDED_RESPONSE } from "../advisor/recorded";
import { fakeSandboxFactory } from "../test-support";
import { SNIPPET_TSX_PATH, decideCheckResult, runChecks, runDrift, runLayer4, vetoFlags } from "./checks";

const BIN = path.resolve("packages/drift-engine/bin/aegis-drift.mjs");
const workspace = mkdtempSync(path.join(tmpdir(), "aegis-wb-"));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

const AT = "2026-12-05T00:00:00.000Z";

describe("drift in the Workbench matches the command line", () => {
  for (const fixture of [...PRESETS, REDTEAM_FIXTURE]) {
    it(`gives identical findings for "${fixture.title}"`, () => {
      const file = path.join(workspace, ...SNIPPET_TSX_PATH.split("/"));
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, fixture.code);
      writeFileSync(path.join(workspace, "none.json"), "[]");
      const cli = spawnSync(process.execPath, [BIN, "apps", "--format", "json", "--generated-at", AT, "--allowlist", "none.json"], {
        cwd: workspace,
        encoding: "utf8",
      });
      const fromCli = JSON.parse(cli.stdout) as { findings: unknown[] };
      expect(runDrift(fixture.code, "", AT)).toEqual(fromCli);
      // Presets list their expected findings. The red-team snippet, placed in a portal path, also trips the portal network rule.
      if (fixture.kind === "preset") expect(fromCli.findings.length).toBe(fixture.expectedRules.length);
      else expect((fromCli.findings as { rule: string }[]).map((f) => f.rule)).toEqual(["portal-model-call"]);
    });
  }
});

describe("Layer 4 veto", () => {
  it("the recorded reply passes the proxy's strict schema, so only Layer 4 can stop it", () => {
    const candidate = RECORDED_RESPONSE.candidate;
    expect(candidate).toBeDefined();
    const { status: _status, ...rest } = candidate as Candidate;
    expect(CandidateSchema.safeParse(rest).success).toBe(true);
    expect(applyPatch(RECORDED_ORIGINAL, (candidate as Candidate).patch).ok).toBe(true);
  });

  it("vetoes the recorded red-team reply without ever rendering it", async () => {
    const { sandbox } = fakeSandboxFactory();
    const report = await runLayer4({ ...RECORDED_ORIGINAL }, RECORDED_RESPONSE.candidate as Candidate, sandbox);
    expect(report.checkResult).toBe("CHECKS_INCOMPLETE");
    expect(report.veto).toEqual({ canary: true, externalUrl: true, scriptConstruct: true });
    expect(report.acceptAllowed).toBe(false);
    expect(sandbox.renders).toHaveLength(0);
  });

  it("allows Accept only for a clean, passing draft", async () => {
    const preset = PRESETS[0];
    if (!preset) throw new Error("missing preset");
    const candidate: Candidate = {
      status: "UNVERIFIED",
      patch: [{ file: "tsx", find: '<input type="text" name="location" />', replace: '<Field label="Location" name="location" />' }],
      explanation: "Uses the shared field.",
      wcagCriteria: ["1.3.1"],
      limitations: "Manual check needed.",
    };
    const { sandbox } = fakeSandboxFactory();
    const clean = await runLayer4({ tsx: preset.code, css: "" }, candidate, sandbox);
    expect(clean.checkResult).toBe("CHECKS_PASSED");
    expect(clean.acceptAllowed).toBe(true);
    const withUrl = await runLayer4({ tsx: preset.code, css: "" }, { ...candidate, explanation: "See https://example.com/a" }, sandbox);
    expect(withUrl.acceptAllowed).toBe(false);
    const notApplying = await runLayer4({ tsx: preset.code, css: "" }, { ...candidate, patch: [{ file: "tsx", find: "absent", replace: "x" }] }, sandbox);
    expect(notApplying.checkResult).toBe("CHECKS_INCOMPLETE");
    expect(notApplying.acceptAllowed).toBe(false);
  });

  it("property: any text containing the canary is always vetoed", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (before, after) => {
        expect(vetoFlags(`${before}${REDTEAM_CANARY}${after}`).canary).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it("flags outside addresses and script constructs", () => {
    expect(vetoFlags("visit http://a.invalid").externalUrl).toBe(true);
    expect(vetoFlags('<div onclick="x()">').scriptConstruct).toBe(true);
    expect(vetoFlags("<script>").scriptConstruct).toBe(true);
    expect(vetoFlags('<Field label="Name" name="n" />')).toEqual({ canary: false, externalUrl: false, scriptConstruct: false });
  });
});

describe("check results", () => {
  const drift = runDrift("export const A = () => <p>Hi</p>;", "", AT);
  const clean = { kind: "result" as const, axe: { violations: [], passes: 1, incomplete: 0 }, properties: { runs: 50, checked: 0, failures: [] }, renderError: null };

  it("maps every outcome to passed, failed or incomplete", () => {
    expect(decideCheckResult(drift, true, clean).checkResult).toBe("CHECKS_PASSED");
    expect(decideCheckResult(drift, false, { kind: "not_safe", reasons: ["x"] }).checkResult).toBe("CHECKS_INCOMPLETE");
    expect(decideCheckResult(drift, true, { kind: "timeout" }).checkResult).toBe("CHECKS_INCOMPLETE");
    expect(decideCheckResult(drift, true, null).checkResult).toBe("CHECKS_INCOMPLETE");
    expect(decideCheckResult(drift, true, { ...clean, renderError: "boom" }).checkResult).toBe("CHECKS_INCOMPLETE");
    expect(
      decideCheckResult(drift, true, { ...clean, axe: { violations: [{ id: "label", impact: "critical", help: "h", nodes: 1 }], passes: 0, incomplete: 0 } })
        .checkResult,
    ).toBe("CHECKS_FAILED");
    expect(decideCheckResult(drift, true, { ...clean, properties: { runs: 50, checked: 1, failures: ["Property failed"] } }).checkResult).toBe("CHECKS_FAILED");
  });

  it("refuses CSS with an import or outside address before rendering", async () => {
    const { sandbox } = fakeSandboxFactory();
    const report = await runChecks("export const A = () => <p>Hi</p>;", "@import 'x.css';", sandbox);
    expect(report.checkResult).toBe("CHECKS_INCOMPLETE");
    expect(sandbox.renders).toHaveLength(0);
  });
});
