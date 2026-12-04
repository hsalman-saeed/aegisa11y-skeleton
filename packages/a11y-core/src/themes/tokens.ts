/**
 * Typed colour tokens for the three themes. `themes.css` exposes the same
 * values as CSS custom properties; a unit test keeps the two in step.
 * Applications never use these hex values directly, only the CSS variables.
 */

export type ThemeName = "civic" | "clinic" | "workbench";

export interface PortalThemeTokens {
  bg: string;
  surface: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  error: string;
  focus: string;
  bannerBg: string;
  /** Focus ring colour used inside the primary-coloured header band. */
  headerFocus: string;
  /** Background of a hovered table row. */
  rowHover: string;
}

export interface WorkbenchThemeTokens {
  bg: string;
  surface: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  success: string;
  focus: string;
  /** Decorative guide fill only; no contrast requirement applies. */
  guide: string;
}

export const THEME_TOKENS = {
  civic: {
    bg: "#FFFFFF",
    surface: "#EEF2F8",
    text: "#1B2A41",
    textMuted: "#4A5568",
    primary: "#0B3D91",
    onPrimary: "#FFFFFF",
    error: "#B3261E",
    focus: "#B45309",
    bannerBg: "#FDF0D5",
    headerFocus: "#FFFFFF",
    rowHover: "#EEF2F8",
  },
  clinic: {
    bg: "#FFFFFF",
    surface: "#E3F1EE",
    text: "#10302B",
    textMuted: "#44605B",
    primary: "#00695C",
    onPrimary: "#FFFFFF",
    error: "#B3261E",
    focus: "#7A2E8E",
    bannerBg: "#FDF0D5",
    headerFocus: "#7A2E8E",
    rowHover: "#E3F1EE",
  },
  workbench: {
    bg: "#0F1419",
    surface: "#1A222C",
    text: "#E6EDF3",
    textMuted: "#A9B4C0",
    primary: "#9CC4FF",
    onPrimary: "#0F1419",
    danger: "#FF8A80",
    success: "#7EE2A8",
    focus: "#FFD166",
    guide: "#C9B6FF",
  },
} as const satisfies {
  civic: PortalThemeTokens;
  clinic: PortalThemeTokens;
  workbench: WorkbenchThemeTokens;
};

/** CSS custom property name for each token. */
export const TOKEN_CSS_VARIABLES = {
  bg: "--aegis-bg",
  surface: "--aegis-surface",
  text: "--aegis-text",
  textMuted: "--aegis-text-muted",
  primary: "--aegis-primary",
  onPrimary: "--aegis-on-primary",
  error: "--aegis-error",
  focus: "--aegis-focus",
  bannerBg: "--aegis-banner-bg",
  headerFocus: "--aegis-header-focus",
  rowHover: "--aegis-row-hover",
  danger: "--aegis-danger",
  success: "--aegis-success",
  guide: "--aegis-guide",
} as const;

export type TokenName = keyof typeof TOKEN_CSS_VARIABLES;

export const TEXT_MINIMUM = 4.5;
export const NON_TEXT_MINIMUM = 3.0;

export interface ContrastPair {
  /** Row number in the design contrast table. */
  row: number;
  theme: ThemeName;
  foreground: string;
  background: string;
  use: string;
  minimum: typeof TEXT_MINIMUM | typeof NON_TEXT_MINIMUM;
  /** Ratio from the design table, truncated to two decimals. */
  documented: number;
}

const c = THEME_TOKENS.civic;
const k = THEME_TOKENS.clinic;
const w = THEME_TOKENS.workbench;

/** The 43 colour pairs the themes use, with their required minimums. */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { row: 1, theme: "civic", foreground: c.text, background: c.bg, use: "Body text", minimum: 4.5, documented: 14.44 },
  { row: 2, theme: "civic", foreground: c.text, background: c.surface, use: "Text on surface and hovered rows", minimum: 4.5, documented: 12.85 },
  { row: 3, theme: "civic", foreground: c.text, background: c.bannerBg, use: "Banner text", minimum: 4.5, documented: 12.79 },
  { row: 4, theme: "civic", foreground: c.textMuted, background: c.bg, use: "Hint text and disabled text", minimum: 4.5, documented: 7.52 },
  { row: 5, theme: "civic", foreground: c.textMuted, background: c.surface, use: "Hint on surface and disabled button text", minimum: 4.5, documented: 6.69 },
  { row: 6, theme: "civic", foreground: c.onPrimary, background: c.primary, use: "Header text, primary button label", minimum: 4.5, documented: 10.04 },
  { row: 7, theme: "civic", foreground: c.primary, background: c.bg, use: "Link text", minimum: 4.5, documented: 10.04 },
  { row: 8, theme: "civic", foreground: c.primary, background: c.surface, use: "Link on surface", minimum: 4.5, documented: 8.94 },
  { row: 9, theme: "civic", foreground: c.error, background: c.bg, use: "Error text", minimum: 4.5, documented: 6.53 },
  { row: 10, theme: "civic", foreground: c.error, background: c.surface, use: "Error text on surface", minimum: 4.5, documented: 5.81 },
  { row: 11, theme: "civic", foreground: c.textMuted, background: c.bg, use: "Control border", minimum: 3.0, documented: 7.52 },
  { row: 12, theme: "civic", foreground: c.focus, background: c.bg, use: "Focus ring", minimum: 3.0, documented: 5.02 },
  { row: 13, theme: "civic", foreground: c.focus, background: c.surface, use: "Focus ring on surface", minimum: 3.0, documented: 4.46 },
  { row: 14, theme: "civic", foreground: c.focus, background: c.bannerBg, use: "Focus ring on banner", minimum: 3.0, documented: 4.44 },
  { row: 15, theme: "civic", foreground: c.headerFocus, background: c.primary, use: "Focus ring inside the navy header", minimum: 3.0, documented: 10.04 },
  { row: 16, theme: "clinic", foreground: k.text, background: k.bg, use: "Body text", minimum: 4.5, documented: 14.19 },
  { row: 17, theme: "clinic", foreground: k.text, background: k.surface, use: "Text on surface", minimum: 4.5, documented: 12.22 },
  { row: 18, theme: "clinic", foreground: k.text, background: k.bannerBg, use: "Notice text", minimum: 4.5, documented: 12.57 },
  { row: 19, theme: "clinic", foreground: k.textMuted, background: k.bg, use: "Hint text and disabled text", minimum: 4.5, documented: 6.84 },
  { row: 20, theme: "clinic", foreground: k.textMuted, background: k.surface, use: "Hint and unavailable slot on surface", minimum: 4.5, documented: 5.89 },
  { row: 21, theme: "clinic", foreground: k.onPrimary, background: k.primary, use: "Primary button label, selected slot", minimum: 4.5, documented: 6.61 },
  { row: 22, theme: "clinic", foreground: k.primary, background: k.bg, use: "Site name, link text", minimum: 4.5, documented: 6.61 },
  { row: 23, theme: "clinic", foreground: k.primary, background: k.surface, use: "Link on surface", minimum: 4.5, documented: 5.69 },
  { row: 24, theme: "clinic", foreground: k.error, background: k.bg, use: "Error text", minimum: 4.5, documented: 6.53 },
  { row: 25, theme: "clinic", foreground: k.error, background: k.surface, use: "Error text on surface", minimum: 4.5, documented: 5.62 },
  { row: 26, theme: "clinic", foreground: k.textMuted, background: k.bg, use: "Control border", minimum: 3.0, documented: 6.84 },
  { row: 27, theme: "clinic", foreground: k.focus, background: k.bg, use: "Focus ring", minimum: 3.0, documented: 8.04 },
  { row: 28, theme: "clinic", foreground: k.focus, background: k.surface, use: "Focus ring on surface", minimum: 3.0, documented: 6.93 },
  { row: 29, theme: "clinic", foreground: k.focus, background: k.bannerBg, use: "Focus ring on notices", minimum: 3.0, documented: 7.12 },
  { row: 30, theme: "workbench", foreground: w.text, background: w.bg, use: "Body text", minimum: 4.5, documented: 15.66 },
  { row: 31, theme: "workbench", foreground: w.text, background: w.surface, use: "Text on panels and diff lines", minimum: 4.5, documented: 13.57 },
  { row: 32, theme: "workbench", foreground: w.textMuted, background: w.bg, use: "Meta text", minimum: 4.5, documented: 8.79 },
  { row: 33, theme: "workbench", foreground: w.textMuted, background: w.surface, use: "Meta text on panels", minimum: 4.5, documented: 7.62 },
  { row: 34, theme: "workbench", foreground: w.onPrimary, background: w.primary, use: "Primary button label", minimum: 4.5, documented: 10.36 },
  { row: 35, theme: "workbench", foreground: w.primary, background: w.bg, use: "Link text", minimum: 4.5, documented: 10.36 },
  { row: 36, theme: "workbench", foreground: w.primary, background: w.surface, use: "Link on panels", minimum: 4.5, documented: 8.97 },
  { row: 37, theme: "workbench", foreground: w.danger, background: w.bg, use: "Error text", minimum: 4.5, documented: 8.1 },
  { row: 38, theme: "workbench", foreground: w.danger, background: w.surface, use: "Removed lines, blocked and failed statuses", minimum: 4.5, documented: 7.02 },
  { row: 39, theme: "workbench", foreground: w.success, background: w.bg, use: "Success text", minimum: 4.5, documented: 11.75 },
  { row: 40, theme: "workbench", foreground: w.success, background: w.surface, use: "Added lines, passed statuses", minimum: 4.5, documented: 10.18 },
  { row: 41, theme: "workbench", foreground: w.textMuted, background: w.surface, use: "Control border", minimum: 3.0, documented: 7.62 },
  { row: 42, theme: "workbench", foreground: w.focus, background: w.bg, use: "Focus ring", minimum: 3.0, documented: 12.83 },
  { row: 43, theme: "workbench", foreground: w.focus, background: w.surface, use: "Focus ring on panels", minimum: 3.0, documented: 11.12 },
];

/**
 * Pairs the components also draw that are not in the design table.
 * They are checked against the same minimums.
 */
export const SUPPLEMENTARY_PAIRS: readonly Omit<ContrastPair, "row" | "documented">[] = [
  { theme: "civic", foreground: c.onPrimary, background: c.error, use: "Danger button label", minimum: 4.5 },
  { theme: "clinic", foreground: k.onPrimary, background: k.error, use: "Danger button label", minimum: 4.5 },
  { theme: "civic", foreground: c.primary, background: c.bannerBg, use: "Link inside a notice", minimum: 4.5 },
  { theme: "clinic", foreground: k.primary, background: k.bannerBg, use: "Link inside a notice", minimum: 4.5 },
  { theme: "civic", foreground: c.textMuted, background: c.bannerBg, use: "Hint inside a notice", minimum: 4.5 },
  { theme: "clinic", foreground: k.textMuted, background: k.bannerBg, use: "Hint inside a notice", minimum: 4.5 },
  { theme: "civic", foreground: c.error, background: c.bannerBg, use: "Error text inside a notice", minimum: 4.5 },
];

/** Pairs the design forbids. A test proves each one really fails. */
export const FORBIDDEN_PAIRS: readonly { foreground: string; background: string; reason: string }[] = [
  {
    foreground: c.focus,
    background: c.primary,
    reason: "Civic amber focus ring on the navy header; the header uses the white ring instead.",
  },
  {
    foreground: k.focus,
    background: k.primary,
    reason: "Clinic plum focus ring touching a teal selected slot; the 2 px offset keeps the ring on the page background.",
  },
];
