/// <reference types="node" />
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { contrastRatio, meetsMinimum, relativeLuminance, truncateRatio } from "./contrast";
import {
  CONTRAST_PAIRS,
  FORBIDDEN_PAIRS,
  NON_TEXT_MINIMUM,
  SUPPLEMENTARY_PAIRS,
  TEXT_MINIMUM,
  THEME_TOKENS,
  TOKEN_CSS_VARIABLES,
  type TokenName,
} from "./tokens";

const themesCss = readFileSync(new URL("./themes.css", import.meta.url), "utf8");

describe("contrast maths", () => {
  it("matches the reference extremes", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBe(21);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBe(1);
    expect(relativeLuminance("#FFFFFF")).toBe(1);
    expect(relativeLuminance("#000000")).toBe(0);
  });

  it("is symmetric", () => {
    expect(contrastRatio("#1B2A41", "#EEF2F8")).toBe(contrastRatio("#EEF2F8", "#1B2A41"));
  });

  it("truncates and never rounds up", () => {
    expect(truncateRatio(4.499999)).toBe(4.49);
    expect(truncateRatio(2.999)).toBe(2.99);
    expect(truncateRatio(4.5)).toBe(4.5);
    expect(meetsMinimum("#767676", "#FFFFFF", 4.5)).toBe(true);
    expect(meetsMinimum("#777777", "#FFFFFF", 4.5)).toBe(false);
  });

  it("rejects colours that are not six-digit hex", () => {
    expect(() => relativeLuminance("#FFF")).toThrow();
    expect(() => relativeLuminance("red")).toThrow();
  });
});

describe("theme contrast table", () => {
  it("has the 43 design pairs in order", () => {
    expect(CONTRAST_PAIRS).toHaveLength(43);
    CONTRAST_PAIRS.forEach((pair, index) => expect(pair.row).toBe(index + 1));
  });

  it.each(CONTRAST_PAIRS.map((pair) => [pair.row, pair.theme, pair.use, pair] as const))(
    "row %i (%s, %s) meets its minimum and matches the design value",
    (_row, _theme, _use, pair) => {
      const exact = contrastRatio(pair.foreground, pair.background);
      const truncated = truncateRatio(exact);
      expect([TEXT_MINIMUM, NON_TEXT_MINIMUM]).toContain(pair.minimum);
      expect(truncated).toBeGreaterThanOrEqual(pair.minimum);
      expect(truncated).toBe(pair.documented);
    },
  );

  it("supplementary pairs drawn by components also meet their minimums", () => {
    for (const pair of SUPPLEMENTARY_PAIRS) {
      expect(meetsMinimum(pair.foreground, pair.background, pair.minimum), `${pair.theme} ${pair.use}`).toBe(true);
    }
  });

  it("forbidden pairs really fail the non-text minimum", () => {
    for (const pair of FORBIDDEN_PAIRS) {
      expect(meetsMinimum(pair.foreground, pair.background, NON_TEXT_MINIMUM), pair.reason).toBe(false);
    }
  });
});

describe("themes.css matches the token table", () => {
  const blockFor = (theme: string): string => {
    const match = themesCss.match(new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`));
    if (!match?.[1]) throw new Error(`No block for ${theme}`);
    return match[1];
  };

  for (const [theme, tokens] of Object.entries(THEME_TOKENS)) {
    it(`${theme} declares every token with the same hex value`, () => {
      const block = blockFor(theme);
      for (const [name, hex] of Object.entries(tokens)) {
        const variable = TOKEN_CSS_VARIABLES[name as TokenName];
        expect(block, `${theme} ${variable}`).toMatch(new RegExp(`${variable}:\\s*${hex};`, "i"));
      }
    });
  }

  it("sets a 3 px focus ring with a 2 px offset", () => {
    expect(themesCss).toMatch(/--aegis-focus-width:\s*3px;/);
    expect(themesCss).toMatch(/--aegis-focus-offset:\s*2px;/);
    expect(themesCss).toMatch(/:focus-visible\s*\{\s*outline: var\(--aegis-focus-width\) solid var\(--aegis-focus\);/);
  });

  it("uses the white ring inside the civic header", () => {
    expect(themesCss).toMatch(/\.aegis-header :focus-visible\s*\{\s*outline-color: var\(--aegis-header-focus\);/);
  });

  it("sets scroll padding for the sticky header", () => {
    expect(themesCss).toMatch(/scroll-padding-top: calc\(var\(--aegis-header-height\) \+ 8px\);/);
  });

  it("turns non-essential motion off for the system setting and the in-app switch", () => {
    expect(themesCss).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(themesCss).toMatch(/html\[data-reduced-motion="true"\] \*/);
    expect(themesCss.match(/animation-duration: 0ms !important;/g)).toHaveLength(2);
    expect(themesCss.match(/transition-duration: 0ms !important;/g)).toHaveLength(2);
  });

  it("never removes the focus outline", () => {
    expect(themesCss).not.toMatch(/outline:\s*(none|0)\b/);
  });
});

describe("contrast properties over the real token pairs", () => {
  const used = [...CONTRAST_PAIRS, ...SUPPLEMENTARY_PAIRS];
  it("every pair the themes draw meets its minimum, and the ratio is symmetric and between 1 and 21", () => {
    fc.assert(
      fc.property(fc.constantFrom(...used), (pair) => {
        const ratio = contrastRatio(pair.foreground, pair.background);
        expect(ratio).toBeCloseTo(contrastRatio(pair.background, pair.foreground), 10);
        expect(ratio).toBeGreaterThanOrEqual(1);
        expect(ratio).toBeLessThanOrEqual(21);
        expect(truncateRatio(ratio)).toBeLessThanOrEqual(ratio);
        expect(meetsMinimum(pair.foreground, pair.background, pair.minimum)).toBe(true);
      }),
      { numRuns: 200, seed: 7741 },
    );
  });
});