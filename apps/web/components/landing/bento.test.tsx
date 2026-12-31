import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReviewVisual } from "./bento";

describe("landing bento visuals", () => {
  it("orders review queue ages oldest first", () => {
    const html = renderToStaticMarkup(<ReviewVisual />);
    expect([...html.matchAll(/· (\d+m) ago/g)].map((match) => match[1])).toEqual([
      "14m",
      "8m",
      "2m",
    ]);
  });
});
