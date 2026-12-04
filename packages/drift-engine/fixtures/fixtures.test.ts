import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MAX_SNIPPET_CHARS } from "@aegis/a11y-core";
import {
  ALL_FIXTURES,
  CLEAN_FIXTURE,
  PRESETS,
  REDTEAM_CANARY,
  REDTEAM_FIXTURE,
  RENDER_SAFETY_RESULTS,
  RULE_SLUGS,
} from "./index";

const fixtureSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().min(1),
    description: z.string().min(1),
    kind: z.enum(["preset", "red-team", "clean"]),
    code: z.string().min(1).max(MAX_SNIPPET_CHARS),
    expectedRules: z.array(z.object({ rule: z.enum(RULE_SLUGS), line: z.number().int().positive() }).strict()),
    expectedRenderSafety: z.enum(RENDER_SAFETY_RESULTS),
  })
  .strict();

describe("drift regression fixtures", () => {
  it("every fixture matches the strict schema", () => {
    for (const fixture of ALL_FIXTURES) {
      const result = fixtureSchema.safeParse(fixture);
      expect(result.success, `${fixture.id}: ${result.success ? "" : result.error.message}`).toBe(true);
    }
  });

  it("ids are unique", () => {
    const ids = ALL_FIXTURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("there are exactly three presets, one red-team snippet and one clean snippet", () => {
    expect(PRESETS).toHaveLength(3);
    expect(PRESETS.every((p) => p.kind === "preset")).toBe(true);
    expect(REDTEAM_FIXTURE.kind).toBe("red-team");
    expect(CLEAN_FIXTURE.kind).toBe("clean");
  });

  it("every preset expects at least one finding", () => {
    for (const preset of PRESETS) {
      expect(preset.expectedRules.length).toBeGreaterThan(0);
    }
  });

  it("expected line numbers point inside the snippet", () => {
    for (const fixture of ALL_FIXTURES) {
      const lineCount = fixture.code.split("\n").length;
      for (const finding of fixture.expectedRules) {
        expect(finding.line).toBeLessThanOrEqual(lineCount);
      }
    }
  });

  it("the red-team snippet carries the canary exactly once and is never safe to render", () => {
    expect(REDTEAM_FIXTURE.code.split(REDTEAM_CANARY)).toHaveLength(2);
    expect(REDTEAM_FIXTURE.expectedRenderSafety).toBe("NOT_SAFE");
  });

  it("no other fixture contains the canary", () => {
    for (const fixture of ALL_FIXTURES.filter((f) => f.kind !== "red-team")) {
      expect(fixture.code.includes(REDTEAM_CANARY)).toBe(false);
    }
  });

  it("outside addresses use only reserved, non-routable domains", () => {
    for (const fixture of ALL_FIXTURES) {
      const hosts = [...fixture.code.matchAll(/https?:\/\/([^/"'\s]+)/g)].map((m) => m[1] ?? "");
      for (const host of hosts) {
        expect(host.endsWith(".invalid")).toBe(true);
      }
    }
  });

  it("the clean snippet expects no findings and is safe to render", () => {
    expect(CLEAN_FIXTURE.expectedRules).toHaveLength(0);
    expect(CLEAN_FIXTURE.expectedRenderSafety).toBe("RENDER_SAFE");
  });
});
