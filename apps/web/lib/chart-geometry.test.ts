import { describe, expect, it } from "vitest";
import {
  bandLayout,
  gridTicks,
  linePath,
  linearScale,
  nearestIndex,
  niceTicks,
  pickTickIndices,
  pointPositions,
  positive,
  spreadLabels,
  stackSegments,
  stepIndex,
} from "./chart-geometry";

describe("linearScale", () => {
  it("maps the domain onto the range, including an inverted y range", () => {
    const y = linearScale([0, 10], [100, 0]);
    expect(y(0)).toBe(100);
    expect(y(10)).toBe(0);
    expect(y(2.5)).toBe(75);
  });
  it("collapses a zero-width domain to the range start", () => {
    expect(linearScale([3, 3], [5, 9])(3)).toBe(5);
  });
});

describe("niceTicks", () => {
  it("rounds the max up to a nice value with zero-based ticks", () => {
    expect(niceTicks(87, 3)).toEqual({ max: 100, ticks: [0, 50, 100] });
    expect(niceTicks(10, 2)).toEqual({ max: 10, ticks: [0, 5, 10] });
  });
  it("never produces fractional ticks for integer data", () => {
    const { ticks } = niceTicks(2, 3, true);
    expect(ticks.every(Number.isInteger)).toBe(true);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(2);
  });
  it("keeps fractional steps clean", () => {
    const { max, ticks } = niceTicks(0.6, 3);
    expect(max).toBeCloseTo(0.6);
    expect(ticks).toEqual([0, 0.2, 0.4, 0.6]);
  });
  it("draws a baseline for empty, zero or non-finite data", () => {
    for (const v of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) expect(niceTicks(v)).toEqual({ max: 1, ticks: [0, 1] });
  });
});

describe("gridTicks", () => {
  it("keeps positive ticks for gridlines and leaves zero for the baseline", () => {
    expect(gridTicks([0, 50, 100])).toEqual([50, 100]);
  });
  it("drops non-finite ticks", () => {
    expect(gridTicks([0, Number.NaN, 2])).toEqual([2]);
  });
});

describe("bandLayout", () => {
  it("splits the width into equal bands, inset by the padding", () => {
    const b = bandLayout(4, 400, 50, 0.2);
    expect(b.step).toBe(100);
    expect(b.bandwidth).toBe(80);
    expect(b.left(0)).toBe(60);
    expect(b.center(1)).toBe(200);
  });
  it("caps the band width and keeps the band centred in its step", () => {
    const b = bandLayout(1, 400, 0, 0.2, 48);
    expect(b.bandwidth).toBe(48);
    expect(b.left(0)).toBe(176);
    expect(b.center(0)).toBe(200);
  });
  it("survives zero categories and negative width", () => {
    expect(bandLayout(0, -5).step).toBe(0);
  });
});

describe("pointPositions", () => {
  it("spreads points edge to edge and centres a single one", () => {
    expect(pointPositions(3, 100, 10)).toEqual([10, 60, 110]);
    expect(pointPositions(1, 100, 10)).toEqual([60]);
    expect(pointPositions(0, 100)).toEqual([]);
  });
});

describe("pickTickIndices", () => {
  it("labels every category when they fit", () => {
    expect(pickTickIndices(4, 400, 50)).toEqual([0, 1, 2, 3]);
  });
  it("thins labels but keeps the first and last, without crowding the end", () => {
    const idx = pickTickIndices(30, 300, 60);
    expect(idx[0]).toBe(0);
    expect(idx.at(-1)).toBe(29);
    expect(idx.length).toBeLessThanOrEqual(5);
    for (let k = 1; k < idx.length; k++) expect(idx[k]! - idx[k - 1]!).toBeGreaterThan(0);
  });
  it("keeps a full stride between the last two labels", () => {
    expect(pickTickIndices(30, 330, 55)).toEqual([0, 6, 12, 18, 29]);
  });
  it("handles empty and single input", () => {
    expect(pickTickIndices(0, 100, 50)).toEqual([]);
    expect(pickTickIndices(1, 100, 50)).toEqual([0]);
  });
});

describe("stackSegments", () => {
  it("accumulates running totals and ignores negatives and NaN", () => {
    expect(stackSegments([2, 3, -1, Number.NaN, 4])).toEqual([
      { y0: 0, y1: 2 },
      { y0: 2, y1: 5 },
      { y0: 5, y1: 5 },
      { y0: 5, y1: 5 },
      { y0: 5, y1: 9 },
    ]);
  });
});

describe("linePath", () => {
  const pts = [{ x: 0, y: 10 }, { x: 10, y: 4 }, { x: 20, y: 6 }];
  it("draws straight segments", () => {
    expect(linePath(pts)).toBe("M0 10L10 4L20 6");
  });
  it("holds each value until the next x in step mode", () => {
    expect(linePath(pts, true)).toBe("M0 10H10V4H20V6");
  });
  it("returns an empty path for no points", () => {
    expect(linePath([])).toBe("");
  });
});

describe("spreadLabels", () => {
  it("leaves well-separated labels alone", () => {
    expect(spreadLabels([10, 50, 90], 14, 0, 100)).toEqual([10, 50, 90]);
  });
  it("pushes colliding labels apart and keeps the input order", () => {
    const out = spreadLabels([52, 50, 51], 14, 0, 100);
    const sorted = [...out].sort((a, b) => a - b);
    for (let k = 1; k < sorted.length; k++) expect(sorted[k]! - sorted[k - 1]!).toBeGreaterThanOrEqual(14);
    expect(out[1]!).toBeLessThan(out[2]!);
    expect(out[2]!).toBeLessThan(out[0]!);
  });
  it("stays inside the bounds when pushed past the bottom", () => {
    const out = spreadLabels([98, 99, 100], 14, 0, 100);
    expect(Math.max(...out)).toBeLessThanOrEqual(100);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
    const sorted = [...out].sort((a, b) => a - b);
    expect(sorted[1]! - sorted[0]!).toBeGreaterThanOrEqual(14);
  });
});

describe("nearestIndex and stepIndex", () => {
  it("finds the closest category centre", () => {
    expect(nearestIndex(130, [50, 150, 250])).toBe(1);
    expect(nearestIndex(-40, [50, 150, 250])).toBe(0);
    expect(nearestIndex(999, [50, 150, 250])).toBe(2);
    expect(nearestIndex(5, [])).toBe(-1);
  });
  it("moves with arrows, clamps at the ends, jumps with Home and End", () => {
    expect(stepIndex("ArrowRight", 1, 4)).toBe(2);
    expect(stepIndex("ArrowRight", 3, 4)).toBe(3);
    expect(stepIndex("ArrowLeft", 0, 4)).toBe(0);
    expect(stepIndex("ArrowLeft", -1, 4)).toBe(3);
    expect(stepIndex("Home", 2, 4)).toBe(0);
    expect(stepIndex("End", 0, 4)).toBe(3);
    expect(stepIndex("a", 0, 4)).toBeNull();
    expect(stepIndex("ArrowDown", 0, 4)).toBeNull();
    expect(stepIndex("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("positive", () => {
  it("passes finite positives and zeroes everything else", () => {
    expect(positive(3.5)).toBe(3.5);
    for (const v of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) expect(positive(v)).toBe(0);
  });
});
