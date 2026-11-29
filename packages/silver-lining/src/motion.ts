/**
 * Motion tokens (DESIGN.md "Motion", docs/design/silver-lining.md section 6).
 * One easing and three durations, all inside the 120-180 ms budget. `pulse` is
 * the period of the single exempt animation: an opacity-only pulse on skeletons
 * and live indicators. There are no springs and no overshoot curves.
 */
export const MOTION = {
  duration: { fast: 120, base: 150, slow: 180 },
  pulse: 1600,
  easing: [0.2, 0, 0, 1],
} as const;

export const MOTION_MIN_MS = 120;
export const MOTION_MAX_MS = 180;
export const MOTION_EASING_CSS = `cubic-bezier(${MOTION.easing.join(", ")})`;

export type MotionDuration = keyof typeof MOTION.duration;
export const MOTION_DURATIONS = Object.keys(MOTION.duration) as MotionDuration[];
