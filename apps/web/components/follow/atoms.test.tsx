import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StatusBadge } from "./atoms";

describe("StatusBadge", () => {
  it.each(["urgent", "attention", "healthy", "neutral"] as const)(
    "%s renders an ink label with a status-coloured dot on its soft wash",
    (tone) => {
      const html = renderToStaticMarkup(<StatusBadge tone={tone} label="in review" />);
      expect(html).toContain(`bg-${tone}-soft`);
      expect(html).toContain("text-ink");
      expect(html).toContain(`bg-${tone}`);
      expect(html).not.toContain(`text-${tone}`);
      expect(html).toContain("in review");
    },
  );
});
