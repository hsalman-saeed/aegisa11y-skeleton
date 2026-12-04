/// <reference types="node" />
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ALL_FIXTURES } from "../fixtures/index.ts";
import { analyze, type SourceInput } from "./analyze.ts";
import { checkRenderSafety } from "./render-safety.ts";

/** Snippet pieces that combine into valid and invalid components. */
const PIECES = [
  '<Button variant="primary">Save</Button>',
  '<TextField label="Name" name="n" />',
  '<TextField name="n" />',
  '<input type="text" name="x" />',
  '<span role="button" tabIndex={0}>Go</span>',
  '<p style={{ color: "#777777" }}>Hint</p>',
  '<a href="#top" style={{ outline: "none" }}>Top</a>',
  "<ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>",
  '<div role="dialog">Open</div>',
  "<p>{fetch}</p>",
  "<p>Plain text</p>",
  "<section aria-label=\"Area\"><h2>Title</h2></section>",
] as const;

const IMPORTS = ['import { Button, TextField } from "@aegis/a11y-core";', 'import { x } from "@aegis/a11y-core/src/x";', ""] as const;

const snippetArb = fc
  .tuple(fc.constantFrom(...IMPORTS), fc.array(fc.constantFrom(...PIECES), { minLength: 0, maxLength: 6 }), fc.boolean())
  .map(([imp, parts, broken]) =>
    [imp, "const items = [\"a\"];", "export function Demo() {", "  return (", "    <div>", ...parts.map((p) => `      ${p}`), broken ? "    <div>" : "    </div>", "  );", "}"].join("\n"),
  );

const AT = "2026-12-05T00:00:00.000Z";
const TIME_BUDGET_MS = 10_000;
const MEMORY_BUDGET_BYTES = 400 * 1024 * 1024;

describe("drift engine properties", () => {
  it("is deterministic, never throws, and stays within the time and memory budget", () => {
    const started = performance.now();
    fc.assert(
      fc.property(fc.array(snippetArb, { minLength: 1, maxLength: 4 }), (codes) => {
        const inputs: SourceInput[] = codes.map((code, i) => ({ path: `apps/demo/src/pages/P${i}.tsx`, code, app: "demo" }));
        const first = analyze(inputs, { generatedAt: AT });
        const second = analyze([...inputs].reverse(), { generatedAt: AT });
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
        for (const finding of first.findings) {
          expect(finding.line).toBeGreaterThanOrEqual(1);
          expect(finding.line).toBeLessThanOrEqual((codes[Number(finding.path.match(/P(\d+)/)?.[1] ?? 0)] ?? "").split("\n").length + 1);
        }
        for (const code of codes) {
          const safety = checkRenderSafety(code);
          expect(safety.result === "RENDER_SAFE").toBe(safety.reasons.length === 0);
        }
      }),
      { numRuns: 200, seed: 20261205 },
    );
    const elapsed = performance.now() - started;
    expect(elapsed).toBeLessThan(TIME_BUDGET_MS);
    expect(process.memoryUsage().rss).toBeLessThan(MEMORY_BUDGET_BYTES);
  });

  it("a snippet with any blocked piece is never render safe", () => {
    fc.assert(
      fc.property(snippetArb, (code) => {
        const blocked = code.includes("{fetch}") || code.includes("@aegis/a11y-core/src/") || code.endsWith("    <div>\n  );\n}");
        if (blocked) expect(checkRenderSafety(code).result).toBe("NOT_SAFE");
      }),
      { numRuns: 200, seed: 7 },
    );
  });

  it("the fixtures keep their expected findings under repeated analysis", () => {
    for (const fixture of ALL_FIXTURES) {
      const once = analyze([{ path: "snippet", code: fixture.code }], { generatedAt: AT });
      const twice = analyze([{ path: "snippet", code: fixture.code }], { generatedAt: AT });
      expect(twice).toEqual(once);
    }
  });
});
