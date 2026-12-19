import { describe, expect, it } from "vitest";
import { tokenizeRichLinks } from "./rich-links";

describe("tokenizeRichLinks", () => {
  it("tokenizes issue keys, @mentions, and PR references cleanly", () => {
    expect(tokenizeRichLinks("Ask @claude about TLY-42 and PR#354 now.")).toEqual([
      { kind: "text", value: "Ask " },
      { kind: "mention", value: "@claude" },
      { kind: "text", value: " about " },
      { kind: "issue", value: "TLY-42" },
      { kind: "text", value: " and " },
      { kind: "pr", value: "PR#354" },
      { kind: "text", value: " now." },
    ]);
  });

  it("leaves plain prose untouched as a single text token", () => {
    expect(tokenizeRichLinks("Nothing special here.")).toEqual([
      { kind: "text", value: "Nothing special here." },
    ]);
  });
});
