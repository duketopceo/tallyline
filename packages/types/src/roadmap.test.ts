import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRoadmap } from "./roadmap.js";

const REAL = readFileSync(new URL("./__fixtures__/tallyline-ROADMAP.md", import.meta.url), "utf8");

const SYNTHETIC = [
  "# Roadmap",
  "",
  "## Now",
  "",
  "- [x] Ship the portfolio view",
  "- [ ] Add repo sync",
  "* [X] Uppercase done",
  "- plain bullet, not an item",
  "",
  "## Later",
  "",
  "| Item | Status |",
  "|---|---|",
  "| Billing | Done |",
  "| iOS widgets | In progress |",
  "| Teams | shipped |",
  "| Templates | Planned |",
  "",
  "```",
  "- [ ] fenced item",
  "```",
].join("\n");

describe("parseRoadmap", () => {
  it("reads checkbox items with section and done flag", () => {
    const now = parseRoadmap(SYNTHETIC).items.filter((i) => i.section === "Now");
    expect(now.map((i) => [i.title, i.done])).toEqual([
      ["Ship the portfolio view", true],
      ["Add repo sync", false],
      ["Uppercase done", true],
    ]);
    expect(now[0]!.line).toBe(5);
  });

  it("reads a | Item | Status | table with done flags", () => {
    const later = parseRoadmap(SYNTHETIC).items.filter((i) => i.section === "Later");
    expect(later.map((i) => [i.title, i.done])).toEqual([
      ["Billing", true],
      ["iOS widgets", false],
      ["Teams", true],
      ["Templates", false],
    ]);
    expect(later[1]!.status).toBe("In progress");
  });

  it("ignores fenced items and plain bullets, and reports no problems", () => {
    const r = parseRoadmap(SYNTHETIC);
    expect(r.items.map((i) => i.title)).not.toContain("fenced item");
    expect(r.items).toHaveLength(7);
    expect(r.problems).toEqual([]);
  });

  it("gives each item an ordinal in document order", () => {
    expect(parseRoadmap(SYNTHETIC).items.map((i) => i.ordinal)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("returns no items and one problem for an empty file", () => {
    for (const input of ["", "   \n\n"]) {
      const r = parseRoadmap(input);
      expect(r.items).toEqual([]);
      expect(r.problems).toHaveLength(1);
    }
  });

  it("returns no items and one problem for binary-looking input", () => {
    const r = parseRoadmap("\u0000\u0001\u0002PNG" + "\u0000".repeat(100));
    expect(r.items).toEqual([]);
    expect(r.problems).toHaveLength(1);
  });

  it("degrades gracefully on the real tallyline ROADMAP.md: no throw, a problem per table without a status column", () => {
    const r = parseRoadmap(REAL);
    expect(r.items).toEqual([]);
    expect(r.problems.length).toBeGreaterThan(0);
    expect(r.problems.every((p) => p.line > 0 && p.message.length > 0)).toBe(true);
  });

  it("stays fast on a large table", () => {
    const rows = Array.from({ length: 20_000 }, (_, i) => `| t${i} | done |`);
    const t0 = performance.now();
    const r = parseRoadmap(["| Item | Status |", "|---|---|", ...rows].join("\n"));
    expect(performance.now() - t0).toBeLessThan(500);
    expect(r.items).toHaveLength(20_000);
  });

  it("recognizes symbol statuses, with or without a trailing word", () => {
    const md = ["| Item | Status |", "|---|---|", "| A | ✅ |", "| B | ✔ |", "| C | ✅ Done |", "| D | Doner |", "| E | Planned |"].join("\n");
    expect(parseRoadmap(md).items.map((i) => [i.title, i.done])).toEqual([
      ["A", true],
      ["B", true],
      ["C", true],
      ["D", false],
      ["E", false],
    ]);
  });

  it("keeps escaped pipes inside one table cell", () => {
    const md = ["| Item | Status |", "|---|---|", "| A \\| B | done |"].join("\n");
    const item = parseRoadmap(md).items[0]!;
    expect(item.title).toBe("A | B");
    expect(item.done).toBe(true);
  });

  it("numbers items per section so earlier sections do not shift later ordinals", () => {
    const before = parseRoadmap("## A\n- [ ] one\n## B\n- [ ] two\n- [ ] three");
    const after = parseRoadmap("## A\n- [ ] one\n- [ ] extra\n## B\n- [ ] two\n- [ ] three");
    expect(before.items.map((i) => i.sectionOrdinal)).toEqual([0, 0, 1]);
    expect(after.items.filter((i) => i.section === "B").map((i) => i.sectionOrdinal)).toEqual([0, 1]);
  });

  it("only closes a fence with the same marker, enough length and no trailing text", () => {
    const md = ["````", "```", "- [x] inside long fence", "```` trailing", "- [ ] still inside", "````", "- [ ] outside"].join("\n");
    expect(parseRoadmap(md).items.map((i) => i.title)).toEqual(["outside"]);
  });

  it("reports TRUNCATED when lines past the scan limit were dropped", () => {
    const md = `- [ ] first\n${"\n".repeat(100_050)}- [ ] late`;
    const r = parseRoadmap(md);
    expect(r.problems.map((p) => p.code)).toContain("TRUNCATED");
    expect(parseRoadmap("- [ ] first\n").problems).toEqual([]);
  });
});
