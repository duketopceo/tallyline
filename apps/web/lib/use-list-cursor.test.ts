import { describe, expect, it } from "vitest";
import { stepCursor } from "./use-list-cursor";

describe("stepCursor", () => {
  it("moves with j/k and ArrowUp/ArrowDown, Home, and End", () => {
    expect(stepCursor(-1, "j", 4)).toBe(0);
    expect(stepCursor(-1, "ArrowUp", 4)).toBe(0);
    expect(stepCursor(0, "j", 4)).toBe(1);
    expect(stepCursor(1, "ArrowDown", 4)).toBe(2);
    expect(stepCursor(2, "k", 4)).toBe(1);
    expect(stepCursor(1, "ArrowUp", 4)).toBe(0);
    expect(stepCursor(2, "Home", 4)).toBe(0);
    expect(stepCursor(0, "End", 4)).toBe(3);
  });

  it("clamps at both ends without wrapping", () => {
    expect(stepCursor(0, "k", 3)).toBe(0);
    expect(stepCursor(0, "ArrowUp", 3)).toBe(0);
    expect(stepCursor(2, "j", 3)).toBe(2);
    expect(stepCursor(2, "ArrowDown", 3)).toBe(2);
  });

  it("returns -1 when count is zero and leaves other keys unchanged", () => {
    expect(stepCursor(0, "j", 0)).toBe(-1);
    expect(stepCursor(-1, "Home", 0)).toBe(-1);
    expect(stepCursor(1, "x", 3)).toBe(1);
    expect(stepCursor(1, "Enter", 3)).toBe(1);
  });
});
