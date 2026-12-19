/**
 * Non-colour scales (DESIGN.md typography, rounded, spacing). One source for the
 * CSS, the Tailwind `@theme` file and the Swift enums. Spacing is a 4 px base:
 * the keys are Tailwind multipliers, so `p-3` is 12 px.
 */
export const SPACING_BASE_PX = 4;

export const SPACING = { "1": 4, "2": 8, "3": 12, "4": 16, "6": 24, "8": 32 } as const;

export const RADIUS = { xs: 4, sm: 6, md: 8, lg: 10, xl: 14 } as const;
export const RADIUS_PILL_PX = 9999;

export interface TypeStep {
  size: number;
  lineHeight: number;
  /** px; 0 means no letter-spacing declaration. */
  letterSpacing: number;
  /** Extra Tailwind class names that share this step's values. */
  aliases?: readonly string[];
}

/** Keys are Tailwind `--text-*` names. */
export const TYPE: Record<string, TypeStep> = {
  micro: { size: 11, lineHeight: 1.3, letterSpacing: 0.35, aliases: ["2xs"] },
  xs: { size: 12, lineHeight: 1.4, letterSpacing: 0.05 },
  body: { size: 13, lineHeight: 1.5, letterSpacing: -0.05 },
  sm: { size: 14, lineHeight: 1.55, letterSpacing: -0.08 },
  title: { size: 15, lineHeight: 1.38, letterSpacing: -0.2 },
  headline: { size: 17, lineHeight: 1.3, letterSpacing: -0.35 },
  "2xl": { size: 24, lineHeight: 1.18, letterSpacing: -0.65 },
};

export const FONT_SCALE_PX: readonly number[] = Object.values(TYPE)
  .map((t) => t.size)
  .sort((a, b) => a - b);
