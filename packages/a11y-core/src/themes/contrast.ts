/**
 * WCAG 2.x contrast maths. Ratios are exact; `truncateRatio` cuts to two
 * decimals and never rounds up, so a pair can only pass on its real value.
 */

const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const channel = (value: number): number => {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance of a six-digit hex colour such as "#1B2A41". */
export const relativeLuminance = (hex: string): number => {
  if (!HEX_PATTERN.test(hex)) {
    throw new Error(`Expected a six-digit hex colour, got "${hex}".`);
  }
  const r = channel(Number.parseInt(hex.slice(1, 3), 16));
  const g = channel(Number.parseInt(hex.slice(3, 5), 16));
  const b = channel(Number.parseInt(hex.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Exact contrast ratio between two colours, from 1 to 21. */
export const contrastRatio = (foreground: string, background: string): number => {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
};

/** Truncates to two decimals. 4.499 becomes 4.49, never 4.50. */
export const truncateRatio = (ratio: number): number => Math.floor(ratio * 100) / 100;

export const meetsMinimum = (foreground: string, background: string, minimum: number): boolean =>
  truncateRatio(contrastRatio(foreground, background)) >= minimum;
