// Class fragments shared by every kit control. Tokens and Tailwind theme names only:
// no raw colours, durations or curves (DESIGN.md, Control Kit and Motion).

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** 2px accent outline at 2px offset on :focus-visible, on every control. Never removed. */
export const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Inputs lift the border to lining-strong and sit the ring flush with the edge. */
export const FIELD_FOCUS =
  "focus-visible:border-lining-strong focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent";

/** Colour-only transitions at the token duration and easing. Reduced motion drops them. */
export const TRANSITION_COLORS =
  "transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none";

/** Opacity-only transition for tooltips and overlays. */
export const TRANSITION_OPACITY =
  "transition-opacity duration-(--duration-base) ease-standard motion-reduce:transition-none";

/**
 * Touch hit region (R20): the visual size stays, an inset pseudo-element grows the
 * target to 44px on narrow or coarse-pointer layouts.
 */
export const TOUCH_HIT =
  "relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:w-full before:-translate-x-1/2 before:-translate-y-1/2 max-[480px]:before:min-h-11 max-[480px]:before:min-w-11 pointer-coarse:before:min-h-11 pointer-coarse:before:min-w-11";

export type Size = "sm" | "md";
