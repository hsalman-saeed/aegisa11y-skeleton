/**
 * Stylesheet checks: colour literals and removed focus outlines in CSS.
 * Comments are blanked out first (keeping line breaks) so line numbers stay exact.
 */
import { NAMED_COLOURS } from "./named-colours.ts";

export interface CssHit {
  rule: "color-literal" | "inline-focus-override";
  line: number;
  column: number;
  detail: string;
}

const blankComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));

const HEX = /#[0-9a-fA-F]{3,8}\b/;
const FUNCTION_COLOUR = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\s*\(/i;
const WORD = /[a-zA-Z]+/g;

export const findColourLiteral = (value: string): string | null => {
  const withoutVars = value.replace(/var\(\s*--[a-zA-Z0-9-_]+/g, "var(");
  const hex = withoutVars.match(HEX);
  if (hex) return hex[0];
  const fn = withoutVars.match(FUNCTION_COLOUR);
  if (fn) return fn[0].replace(/\s*\($/, "()");
  const withoutStrings = withoutVars.replace(/"[^"]*"|'[^']*'/g, '""');
  for (const word of withoutStrings.match(WORD) ?? []) {
    if (NAMED_COLOURS.has(word.toLowerCase())) return word;
  }
  return null;
};

const OUTLINE_PROPERTIES = new Set(["outline", "outline-style", "outline-width", "outline-color"]);
const REMOVED = /^(none|0|0px|0em|0rem|hidden|transparent)(\s*!important)?$/i;

export const isRemovedOutline = (property: string, value: string): boolean => {
  if (!OUTLINE_PROPERTIES.has(property)) return false;
  const v = value.trim();
  if (property === "outline") return REMOVED.test(v) || /^(none|0)\b/i.test(v);
  return REMOVED.test(v);
};

export const checkCss = (css: string): CssHit[] => {
  const text = blankComments(css);
  const hits: CssHit[] = [];
  const declaration = /([a-zA-Z-]+)\s*:\s*([^;{}]*)(?=;|})/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(text)) !== null) {
    const property = (match[1] ?? "").toLowerCase();
    const value = match[2] ?? "";
    const before = text.slice(0, match.index);
    const line = before.split("\n").length;
    const column = match.index - before.lastIndexOf("\n");
    // A selector such as "a:hover" is not a declaration: skip when the text after it opens a block.
    const rest = text.slice(match.index + match[0].length);
    if (/^\s*\{/.test(rest)) continue;
    const colour = findColourLiteral(value);
    if (colour) hits.push({ rule: "color-literal", line, column, detail: colour });
    if (isRemovedOutline(property, value)) hits.push({ rule: "inline-focus-override", line, column, detail: `${property}: ${value.trim()}` });
  }
  return hits;
};
