// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { isTypingTarget } from "./typing-target";

function input(type: string): HTMLInputElement {
  const el = document.createElement("input");
  el.type = type;
  return el;
}

describe("isTypingTarget", () => {
  it("counts text entry as typing", () => {
    expect(isTypingTarget(input("text"))).toBe(true);
    expect(isTypingTarget(input("search"))).toBe(true);
    expect(isTypingTarget(input("number"))).toBe(true);
    expect(isTypingTarget(document.createElement("textarea"))).toBe(true);
    expect(isTypingTarget(document.createElement("select"))).toBe(true);
  });

  it("leaves shortcuts live on a focused checkbox or radio, so selecting a row keeps j/k working", () => {
    expect(isTypingTarget(input("checkbox"))).toBe(false);
    expect(isTypingTarget(input("radio"))).toBe(false);
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
  });

  it("counts contenteditable as typing and ignores non-elements", () => {
    const div = document.createElement("div");
    // jsdom does not compute isContentEditable; browsers do
    Object.defineProperty(div, "isContentEditable", { value: true });
    expect(isTypingTarget(div)).toBe(true);
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
  });
});
