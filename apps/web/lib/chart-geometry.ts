// Pure geometry and scale helpers for the SVG charts. No DOM, no React.

/** Finite and above zero, else 0: the one rule for what counts toward an axis or a stack. */
export function positive(v: number): number {
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export interface Point {
  x: number;
  y: number;
}

export type Scale = (v: number) => number;

/** Linear map from a domain to a range. A zero-width domain maps everything to the range start. */
export function linearScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  if (span === 0) return () => r0;
  return (v) => r0 + ((v - d0) / span) * (r1 - r0);
}

export interface Ticks {
  max: number;
  ticks: number[];
}

/**
 * Zero-based axis: the smallest "nice" maximum at or above `dataMax` and evenly spaced
 * ticks from 0. Integer data never gets fractional ticks. Empty or non-finite data
 * yields a 0..1 axis so a chart of zeros still draws a baseline.
 */
export function niceTicks(dataMax: number, count = 3, integer = false): Ticks {
  const safe = positive(dataMax);
  if (safe === 0) {
    return { max: 1, ticks: [0, 1] };
  }
  const steps = Math.max(1, Math.floor(count));
  let step = niceStep(safe / steps);
  if (integer) step = Math.max(1, Math.ceil(step));
  const max = Math.ceil(safe / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step / 2; v += step) ticks.push(roundTo(v, step));
  return { max: roundTo(max, step), ticks };
}

/** Y ticks that draw a horizontal gridline; the zero tick is the solid baseline. */
export function gridTicks(ticks: readonly number[]): number[] {
  return ticks.filter((t) => Number.isFinite(t) && t > 0);
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

function roundTo(v: number, step: number): number {
  const digits = Math.max(0, 3 - Math.floor(Math.log10(step)));
  return Number(v.toFixed(Math.min(10, digits)));
}

export interface Bands {
  step: number;
  bandwidth: number;
  /** Left edge of band `i`. */
  left: (i: number) => number;
  /** Centre of band `i`. */
  center: (i: number) => number;
}

/**
 * `count` equal bands across `width` starting at `x0`, each inset by `padding` (0..1 of a
 * step) and never wider than `maxBandwidth`, so a lone bar does not fill the plot.
 */
export function bandLayout(count: number, width: number, x0 = 0, padding = 0.25, maxBandwidth = Number.POSITIVE_INFINITY): Bands {
  const n = Math.max(1, count);
  const step = Math.max(0, width) / n;
  const bandwidth = Math.min(maxBandwidth, step * (1 - Math.min(0.9, Math.max(0, padding))));
  const inset = (step - bandwidth) / 2;
  return {
    step,
    bandwidth,
    left: (i) => x0 + i * step + inset,
    center: (i) => x0 + i * step + step / 2,
  };
}

/** Evenly spread points across `width`: first at x0, last at x0 + width. One point sits centred. */
export function pointPositions(count: number, width: number, x0 = 0): number[] {
  if (count <= 0) return [];
  if (count === 1) return [x0 + width / 2];
  return Array.from({ length: count }, (_, i) => x0 + (i / (count - 1)) * width);
}

/**
 * Indices that get an axis label: always the first and last, and between them as many as
 * fit at `minPx` apart. Prevents overlapping category labels on narrow screens.
 */
export function pickTickIndices(count: number, width: number, minPx: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [0];
  const fit = Math.max(2, Math.floor(width / Math.max(1, minPx)));
  if (fit >= count) return Array.from({ length: count }, (_, i) => i);
  const stride = Math.ceil((count - 1) / (fit - 1));
  const out: number[] = [];
  for (let i = 0; i < count - 1; i += stride) out.push(i);
  const last = count - 1;
  // drop trailing ticks closer to the last than a full stride
  while (out.length > 1 && last - out[out.length - 1]! < stride) out.pop();
  out.push(last);
  return out;
}

export interface Segment {
  y0: number;
  y1: number;
}

/** Running totals for a stacked bar: segment `k` spans [sum of 0..k-1, sum of 0..k]. Negative and NaN count as 0. */
export function stackSegments(values: readonly number[]): Segment[] {
  let acc = 0;
  return values.map((v) => {
    const y0 = acc;
    acc += positive(v);
    return { y0, y1: acc };
  });
}

const f = (n: number) => Number(n.toFixed(2));

/** SVG path through `points`. `step` holds each value until the next x (stepAfter). */
export function linePath(points: readonly Point[], step = false): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points as [Point, ...Point[]];
  let d = `M${f(first.x)} ${f(first.y)}`;
  for (const p of rest) {
    d += step ? `H${f(p.x)}V${f(p.y)}` : `L${f(p.x)} ${f(p.y)}`;
  }
  return d;
}

/**
 * Vertical positions for end-of-series labels: keep each at `minGap` from its neighbour
 * and inside [lo, hi], preserving order. Input order is by series, output matches it.
 */
export function spreadLabels(ys: readonly number[], minGap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const out = order.map((o) => Math.min(hi, Math.max(lo, o.y)));
  for (let k = 1; k < out.length; k++) {
    if (out[k]! - out[k - 1]! < minGap) out[k] = out[k - 1]! + minGap;
  }
  const overflow = (out.at(-1) ?? 0) - hi;
  if (overflow > 0) {
    out[out.length - 1] = hi;
    for (let k = out.length - 2; k >= 0; k--) {
      if (out[k + 1]! - out[k]! < minGap) out[k] = out[k + 1]! - minGap;
    }
  }
  const result = new Array<number>(ys.length).fill(0);
  order.forEach((o, k) => {
    result[o.i] = out[k]!;
  });
  return result;
}

/** Index of the category under pixel `x`, clamped to [0, count - 1]. `positions` are category centres. */
export function nearestIndex(x: number, positions: readonly number[]): number {
  if (positions.length === 0) return -1;
  let best = 0;
  let dist = Math.abs(x - positions[0]!);
  for (let i = 1; i < positions.length; i++) {
    const d = Math.abs(x - positions[i]!);
    if (d < dist) {
      best = i;
      dist = d;
    }
  }
  return best;
}

/** Keyboard step for the active category: arrows move by one, Home/End jump. Returns null for other keys. */
export function stepIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  switch (key) {
    case "ArrowRight":
      return Math.min(last, current < 0 ? 0 : current + 1);
    case "ArrowLeft":
      return Math.max(0, current < 0 ? last : current - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
