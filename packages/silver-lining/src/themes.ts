import { hexToOklch } from "./color.ts";
import { type ThemeInput, type ThemeTokens, generateTheme } from "./generator.ts";

/**
 * Art Deco Gold accent inputs. The generator clamps them for contrast, so these
 * are targets; every consumer takes the accent from the generated tokens.
 */
export const ACCENT_GOLD = { dark: "#dfb856", light: "#8c640c", "hc-dark": "#f2cf6d" } as const;

/** OKLCH at the cookie's 4-decimal precision, so the custom-theme round trip is exact. */
const gold = (hex: string) => {
  const o = hexToOklch(hex);
  const r = (n: number) => +n.toFixed(4);
  return { l: r(o.l), c: r(o.c), h: r(o.h) };
};

export const THEME_IDS = ["dark", "light", "hc-dark"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

/**
 * Shipped theme definitions. Status colours are fixed per theme (section 5).
 * Art Deco Gold: obsidian dark, warm alabaster light, and luminous obsidian
 * high-contrast. `status-attention` is deliberately copper-tangerine, at least
 * 35 degrees of OKLCH hue away from the champagne-gold accent.
 */
export const THEME_INPUTS: Record<ThemeId, ThemeInput> = {
  dark: {
    mode: "dark",
    base: { l: 0.145, c: 0.008, h: 78 },
    accent: gold(ACCENT_GOLD.dark),
    contrast: 30,
    status: { urgent: "#f26b6b", attention: "#f97316", healthy: "#22c58b", neutral: "#9ea3ad" },
  },
  light: {
    mode: "light",
    base: { l: 0.964, c: 0.012, h: 82 },
    accent: gold(ACCENT_GOLD.light),
    contrast: 30,
    status: { urgent: "#b91c1c", attention: "#b84309", healthy: "#04634b", neutral: "#4b5563" },
  },
  "hc-dark": {
    mode: "dark",
    base: { l: 0.13, c: 0.006, h: 78 },
    accent: gold(ACCENT_GOLD["hc-dark"]),
    contrast: 70,
    status: { urgent: "#ff8a8a", attention: "#ff9248", healthy: "#34d399", neutral: "#cbd5e1" },
  },
};

export const THEME_LABELS: Record<ThemeId, string> = {
  dark: "Dark",
  light: "Light",
  "hc-dark": "High contrast dark",
};

export function buildThemes(): Record<ThemeId, ThemeTokens> {
  return Object.fromEntries(
    THEME_IDS.map((id) => [id, generateTheme(THEME_INPUTS[id])]),
  ) as Record<ThemeId, ThemeTokens>;
}
