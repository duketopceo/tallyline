import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePlan } from "./plan.js";

const fx = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");

describe("parsePlan unit forms on real plans", () => {
  it("heading-form plan keeps its units and tags them as heading form", () => {
    const plan = parsePlan(fx("2026-10-10-1506-feat-oauth-org-identity-plan.md"));
    expect(plan.units.map((u) => u.id)).toEqual(Array.from({ length: 9 }, (_, i) => `U${i + 1}`));
    expect(plan.units.every((u) => u.form === "heading")).toBe(true);
    expect(plan.units.every((u) => u.checked === false)).toBe(true);
    expect(plan.problems).toEqual([]);
  });

  it("parses bullet-form units with titles (portfolio overview fixture)", () => {
    const plan = parsePlan(fx("2026-11-09-1400-feat-portfolio-overview-plan.md"));
    expect(plan.units.map((u) => [u.id, u.title, u.form])).toEqual([
      ["U1", "Aggregation service + route", "bullet"],
      ["U2", "Web data + view-model", "bullet"],
      ["U3", "Page", "bullet"],
      ["U4", "Landing + nav", "bullet"],
      ["U5", "Docs", "bullet"],
    ]);
    expect(plan.units[0]!.line).toBe(29);
    expect(plan.problems).toEqual([]);
  });

  it("parses table-form units U1-U5 (floorplan fixture)", () => {
    const plan = parsePlan(fx("2026-11-14-0300-feat-all-repo-floorplan-dashboard-plan.md"));
    expect(plan.units.map((u) => u.id)).toEqual(["U1", "U2", "U3", "U4", "U5"]);
    expect(plan.units.every((u) => u.form === "table")).toBe(true);
    expect(plan.units[0]!.title).toMatch(/^Stats reader: roster/);
    expect(plan.units[0]!.files).toContain("apps/api/src/routes/repo-stats.ts");
    expect(plan.units[0]!.line).toBe(31);
    expect(plan.problems).toEqual([]);
  });

  it("show-site plan: headings win over the overview table, no duplicate problems", () => {
    const plan = parsePlan(fx("2026-12-08-0213-feat-show-site-overhaul-plan.md"));
    expect(plan.units.map((u) => u.id)).toEqual(Array.from({ length: 10 }, (_, i) => `U${i + 1}`));
    expect(plan.units.every((u) => u.form === "heading")).toBe(true);
    expect(plan.units[0]!.title).toBe("Astro scaffold and broadsheet port");
    expect(plan.problems).toEqual([]);
  });

  it("keeps a table-only unit and lets a heading win for the same id", () => {
    const md = [
      "# P",
      "| U-ID | Title | Depends on |",
      "|---|---|---|",
      "| U1 | Table one | none |",
      "| U2 | Table two | U1 |",
      "",
      "### U1. Heading one",
    ].join("\n");
    const plan = parsePlan(md);
    const byId = Object.fromEntries(plan.units.map((u) => [u.id, u]));
    expect(plan.units).toHaveLength(2);
    expect(byId.U1).toMatchObject({ title: "Heading one", form: "heading" });
    expect(byId.U2).toMatchObject({ title: "Table two", form: "table", dependencies: ["U1"] });
  });
});

describe("parsePlan requirements", () => {
  it("parses plain, bold-title, and bold-id requirement forms with stable ids", () => {
    const md = [
      "# P",
      "- R1. Plain text here.",
      "- **R2 Bold title**",
      "- **R3.** Bold id then text",
      "- [x] R4. Checked requirement",
      "- R5a. Suffixed id",
      "  continuation line",
      "- Not a requirement",
    ].join("\n");
    expect(parsePlan(md).requirements).toEqual([
      { id: "R1", text: "Plain text here.", checked: false, line: 2 },
      { id: "R2", text: "Bold title", checked: false, line: 3 },
      { id: "R3", text: "Bold id then text", checked: false, line: 4 },
      { id: "R4", text: "Checked requirement", checked: true, line: 5 },
      { id: "R5a", text: "Suffixed id continuation line", checked: false, line: 6 },
    ]);
  });

  it("reads requirements from the real oauth plan, including R15a", () => {
    const plan = parsePlan(fx("2026-10-10-1506-feat-oauth-org-identity-plan.md"));
    const ids = plan.requirements.map((r) => r.id);
    expect(ids.slice(0, 3)).toEqual(["R1", "R2", "R3"]);
    expect(ids).toContain("R15a");
    expect(plan.requirements[0]!.text).toMatch(/^`users` becomes a global identity/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ignores requirements inside fences and keeps the first of a repeated id", () => {
    const md = ["```", "- R9. fenced", "```", "- R1. first", "- R1. again"].join("\n");
    expect(parsePlan(md).requirements.map((r) => [r.id, r.text])).toEqual([["R1", "first"]]);
  });

  it("returns an empty list when there are none", () => {
    expect(parsePlan("# P\n### U1. One\n").requirements).toEqual([]);
  });
});

describe("parsePlan status and checkboxes", () => {
  const withStatus = (v: string) => parsePlan(`---\ntitle: T\nstatus: ${v}\n---\n\n# T\n`);

  it("reads frontmatter status", () => {
    expect(withStatus("landed").status).toBe("landed");
    expect(withStatus("superseded").status).toBe("superseded");
    expect(withStatus('"landed"').status).toBe("landed");
  });

  it("leaves status undefined when absent, or when only the body mentions it", () => {
    expect(parsePlan("---\ntitle: T\n---\n# T\n").status).toBeUndefined();
    expect(parsePlan("# T\n\nstatus: landed\n").status).toBeUndefined();
  });

  it("marks a unit checked from a `- [x] U2` line and leaves others unchecked", () => {
    const md = ["# P", "- [ ] U1 First", "- [x] U2 Second", "- [X] **U3 Third**"].join("\n");
    expect(parsePlan(md).units.map((u) => [u.id, u.checked, u.form])).toEqual([
      ["U1", false, "bullet"],
      ["U2", true, "bullet"],
      ["U3", true, "bullet"],
    ]);
  });

  it("applies a checkbox line to a heading-form unit of the same id", () => {
    const md = ["# P", "- [x] U1 done already", "", "### U1. One", "", "### U2. Two"].join("\n");
    expect(parsePlan(md).units.map((u) => [u.id, u.form, u.checked])).toEqual([
      ["U1", "heading", true],
      ["U2", "heading", false],
    ]);
  });
});

describe("parsePlan problems on new forms", () => {
  it("reports a duplicate bullet unit without throwing", () => {
    const plan = parsePlan(["- **U3 One**", "- **U3 Two**"].join("\n"));
    expect(plan.units).toHaveLength(1);
    expect(plan.problems.map((p) => [p.unitId, p.code])).toEqual([["U3", "DUPLICATE_ID"]]);
  });

  it("reports a duplicate U3 heading", () => {
    const plan = parsePlan(["### U3. A", "### U3. B"].join("\n"));
    expect(plan.problems.map((p) => p.code)).toEqual(["DUPLICATE_ID"]);
  });

  it("does not throw on empty, binary-looking, or table-only input", () => {
    expect(parsePlan("").units).toEqual([]);
    expect(parsePlan("\u0000\u0001\u0002 garbage").units).toEqual([]);
    expect(parsePlan("| U1 |\n|---|\n").units).toEqual([]);
  });

  it("stays linear on thousands of bullet units", () => {
    const md = Array.from({ length: 20_000 }, (_, i) => `- **U${i} t**`).join("\n");
    const t0 = performance.now();
    parsePlan(md);
    expect(performance.now() - t0).toBeLessThan(500);
  });
});
