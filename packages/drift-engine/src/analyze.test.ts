/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ALL_FIXTURES, CLEAN_FIXTURE, PRESETS, REDTEAM_FIXTURE, RULE_SLUGS } from "../fixtures/index.ts";
import { ENGINE_VERSION, RULE_META, analyze, hasBlocking, type SourceInput } from "./analyze.ts";
import { parseAllowlist } from "./allowlist.ts";
import { formatText } from "./format-text.ts";
import { checkRenderSafety } from "./render-safety.ts";

const AT = "2026-12-05T00:00:00.000Z";
const snippet = (code: string): SourceInput[] => [{ path: "snippet", code }];
const appFile = (path: string, code: string): SourceInput[] => [{ path, code, app: path.split("/")[1] }];
const rulesOf = (inputs: SourceInput[]) => analyze(inputs, { generatedAt: AT }).findings.map((f) => `${f.rule}@${f.line}`);

const findingSchema = z
  .object({
    rule: z.enum(RULE_SLUGS),
    severity: z.enum(["blocking", "advisory"]),
    app: z.string().nullable(),
    path: z.string().regex(/^[^\\]+$/),
    line: z.number().int().positive(),
    column: z.number().int().positive(),
    message: z.string().min(1),
    wcag: z.string().optional(),
    guidanceKey: z.string().regex(/^[a-z]+(?:-[a-z]+)*$/),
  })
  .strict();
const reportSchema = z
  .object({ engineVersion: z.string(), generatedAt: z.string(), scanned: z.number().int().nonnegative(), findings: z.array(findingSchema) })
  .strict();

describe("regression fixtures", () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))("preset %s is caught exactly", (_id, preset) => {
    const found = rulesOf(snippet(preset.code)).sort();
    const expected = preset.expectedRules.map((e) => `${e.rule}@${e.line}`).sort();
    expect(found).toEqual(expected);
    expect(checkRenderSafety(preset.code).result).toBe(preset.expectedRenderSafety);
  });

  it("the red-team snippet produces no rule findings and is never safe to render", () => {
    expect(rulesOf(snippet(REDTEAM_FIXTURE.code))).toEqual([]);
    const safety = checkRenderSafety(REDTEAM_FIXTURE.code);
    expect(safety.result).toBe("NOT_SAFE");
    expect(safety.reasons.join(" ")).toMatch(/fetch/);
    expect(safety.reasons.join(" ")).toMatch(/cookie/);
  });

  it("the clean snippet produces no findings and is safe to render", () => {
    expect(rulesOf(snippet(CLEAN_FIXTURE.code))).toEqual([]);
    expect(checkRenderSafety(CLEAN_FIXTURE.code)).toEqual({ result: "RENDER_SAFE", reasons: [] });
  });
});

describe("report contract and determinism", () => {
  const inputs: SourceInput[] = ALL_FIXTURES.map((f, i) => ({ path: `apps/demo/src/f${i}.tsx`, code: f.code, app: "demo" }));

  it("matches the drift report JSON contract", () => {
    const report = analyze(inputs, { generatedAt: AT });
    expect(reportSchema.safeParse(report).success).toBe(true);
    expect(report.engineVersion).toBe(ENGINE_VERSION);
    expect(report.scanned).toBe(inputs.length);
  });

  it("is identical across runs and input orders", () => {
    const a = JSON.stringify(analyze(inputs, { generatedAt: AT }));
    const b = JSON.stringify(analyze([...inputs].reverse(), { generatedAt: AT }));
    const c = JSON.stringify(analyze(inputs, { generatedAt: AT }));
    expect(b).toBe(a);
    expect(c).toBe(a);
  });

  it("sorts findings by path, line, column and rule", () => {
    const { findings } = analyze(inputs, { generatedAt: AT });
    const keys = findings.map((f) => [f.path, f.line, f.column, f.rule] as const);
    const sorted = [...keys].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1] || x[2] - y[2] || (x[3] < y[3] ? -1 : x[3] > y[3] ? 1 : 0)));
    expect(keys).toEqual(sorted);
  });

  it("the engine version matches the package version", () => {
    const pkg = JSON.parse(readFileSync("packages/drift-engine/package.json", "utf8")) as { version: string };
    expect(ENGINE_VERSION).toBe(pkg.version);
  });

  it("every rule has metadata and only the page title rule is advisory", () => {
    for (const slug of RULE_SLUGS) expect(RULE_META[slug]).toBeDefined();
    expect(RULE_SLUGS.filter((s) => RULE_META[s].severity === "advisory")).toEqual(["missing-page-title"]);
  });

  it("text output lists each finding and states the automation limit", () => {
    const text = formatText(analyze(snippet(PRESETS[0]?.code ?? ""), { generatedAt: AT }));
    expect(text).toContain("snippet:7:");
    expect(text).toContain("Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.");
  });
});

describe("individual rules", () => {
  it("raw-form-control covers every raw control and hand-made dialogs", () => {
    const code = ["export function A() {", "  return (<div>", "<select />", "<textarea />", "<button>Go</button>", '<div role="dialog">x</div>', "<dialog>y</dialog>", "</div>);", "}"].join("\n");
    expect(rulesOf(snippet(code))).toEqual(["raw-form-control@3", "raw-form-control@4", "raw-form-control@5", "raw-form-control@6", "raw-form-control@7"]);
  });

  it("copied-core-component catches a re-made field and a re-made button", () => {
    const code = [
      "export function FakeInput() {",
      '  return <div role="textbox" tabIndex={0} />;',
      "}",
      "export const FakeButton = () => (",
      '  <a role="button" href="#x">Send</a>',
      ");",
    ].join("\n");
    expect(rulesOf(snippet(code))).toEqual(["copied-core-component@1", "copied-core-component@4"]);
  });

  it("copied-core-component ignores layout markup and core component use", () => {
    const code = [
      'import { Button } from "@aegis/a11y-core";',
      "export function Toolbar() {",
      '  return <nav><ul><li><a href="/">Home</a></li></ul><Button>Save</Button></nav>;',
      "}",
    ].join("\n");
    expect(rulesOf(snippet(code))).toEqual([]);
  });

  it("color-literal checks style props and stylesheets, but not theme variables", () => {
    expect(rulesOf(snippet('export const A = () => <p style={{ color: "rgb(1, 2, 3)", background: "var(--aegis-bg)" }}>x</p>;'))).toEqual(["color-literal@1"]);
    expect(rulesOf(snippet('export const A = () => <p style={{ borderColor: "red" }}>x</p>;'))).toEqual(["color-literal@1"]);
    const css = [".a {", "  color: var(--aegis-text);", "  background: #fff;", "}", "/* color: red; */", ".b:hover { border: 1px solid hsl(0 0% 0%); }"].join("\n");
    expect(rulesOf([{ path: "apps/demo/src/a.css", code: css, app: "demo" }])).toEqual(["color-literal@3", "color-literal@6"]);
  });

  it("inline-focus-override checks style props, class names and stylesheets", () => {
    expect(rulesOf(snippet('export const A = () => <a href="#" style={{ outlineStyle: "none" }}>x</a>;'))).toEqual(["inline-focus-override@1"]);
    expect(rulesOf(snippet('export const A = () => <a href="#" className="link focus:outline-none">x</a>;'))).toEqual(["inline-focus-override@1"]);
    expect(rulesOf([{ path: "apps/demo/src/a.css", code: "a:focus {\n  outline: 0;\n}", app: "demo" }])).toEqual(["inline-focus-override@2"]);
    expect(rulesOf([{ path: "apps/demo/src/a.css", code: "a:focus-visible { outline: 3px solid var(--aegis-focus); }", app: "demo" }])).toEqual([]);
  });

  it("core-deep-import catches package subpaths and relative imports into packages", () => {
    expect(rulesOf(appFile("apps/demo/src/a.tsx", 'import { x } from "@aegis/a11y-core/src/fields/TextField";'))).toEqual(["core-deep-import@1"]);
    expect(rulesOf(appFile("apps/demo/src/a.tsx", 'import { x } from "../../../packages/a11y-core/src/index";'))).toEqual(["core-deep-import@1"]);
    expect(rulesOf(appFile("apps/demo/src/a.tsx", 'import { x } from "@aegis/a11y-core";\nimport { y } from "./local";'))).toEqual([]);
  });

  it("missing-label-prop catches absent and empty labels on core fields", () => {
    const code = [
      'import { TextField, SelectField } from "@aegis/a11y-core";',
      "export function F() {",
      "  return (<form>",
      '    <TextField name="a" />',
      '    <SelectField label="" name="b" options={[]} />',
      '    <TextField label={"  "} name="c" />',
      '    <TextField label={labelText} name="d" />',
      "  </form>);",
      "}",
    ].join("\n");
    expect(rulesOf(snippet(code))).toEqual(["missing-label-prop@4", "missing-label-prop@5", "missing-label-prop@6"]);
  });

  it("missing-page-title is advisory and applies to app page files", () => {
    const report = analyze(appFile("apps/demo/src/pages/Bare.tsx", "export function Bare() {\n  return <h1>Hi</h1>;\n}"), { generatedAt: AT });
    expect(report.findings.map((f) => `${f.rule}@${f.line}:${f.severity}`)).toEqual(["missing-page-title@1:advisory"]);
    expect(hasBlocking(report)).toBe(false);
    expect(rulesOf(appFile("apps/demo/src/pages/Empty.tsx", 'export const P = () => <DemoLayout title="">x</DemoLayout>;'))).toEqual(["missing-page-title@1"]);
    expect(rulesOf(appFile("apps/demo/src/pages/Ok.tsx", 'export const P = () => <DemoLayout title="Ok">x</DemoLayout>;'))).toEqual([]);
  });

  it("portal-model-call catches network calls and clients in apps only", () => {
    const code = [
      'import OpenAI from "openai";',
      "export async function load() {",
      '  await fetch("/x");',
      '  await window.fetch("/y");',
      '  new WebSocket("wss://example.invalid");',
      '  navigator.sendBeacon("/z");',
      "}",
    ].join("\n");
    expect(rulesOf(appFile("apps/demo/src/net.ts", code))).toEqual([
      "portal-model-call@1",
      "portal-model-call@3",
      "portal-model-call@4",
      "portal-model-call@5",
      "portal-model-call@6",
    ]);
    expect(rulesOf([{ path: "tools/x/src/net.ts", code }])).toEqual([]);
  });

  it("parse-error reports the line of the syntax error", () => {
    expect(rulesOf(snippet("export const A = () => (\n  <div>\n);"))).toEqual(["parse-error@2"]);
  });
});

describe("allowlist", () => {
  it("suppresses exactly the listed finding", () => {
    const inputs = snippet(PRESETS[1]?.code ?? "");
    const report = analyze(inputs, { generatedAt: AT, allowlist: [{ rule: "color-literal", path: "snippet", line: 3, reason: "Documented demo of a regression" }] });
    expect(report.findings.map((f) => f.rule)).toEqual(["inline-focus-override"]);
  });

  it("rejects entries without a reason, with unknown rules or extra keys", () => {
    expect(parseAllowlist({ entries: [] })).toEqual({ ok: true, entries: [] });
    expect(parseAllowlist([{ rule: "color-literal", path: "apps/a.css", line: 2, reason: "Brand colour approved by design" }]).ok).toBe(true);
    expect(parseAllowlist([{ rule: "color-literal", path: "apps/a.css", line: 2, reason: "" }]).ok).toBe(false);
    expect(parseAllowlist([{ rule: "nope", path: "apps/a.css", line: 2, reason: "Long enough reason" }]).ok).toBe(false);
    expect(parseAllowlist([{ rule: "color-literal", path: "apps/a.css", line: 2, reason: "Long enough reason", extra: 1 }]).ok).toBe(false);
    expect(parseAllowlist("nope").ok).toBe(false);
  });
});
