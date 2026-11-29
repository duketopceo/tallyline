import { readFileSync } from "node:fs";
import {
  followCiSchema,
  followCoreSchema,
  followVersionsSchema,
} from "@tallyline/types";
import { describe, expect, it } from "vitest";
import {
  followCi,
  followCiPermission,
  followCore,
  followCoreEmpty,
  followCoreNoRepo,
  followVersions,
  isMockScreen,
  MOCK_SCREENS,
  overviewRows,
  sidebarProjects,
} from "./design-fixtures";

describe("design fixtures", () => {
  it.each([
    ["followCore", followCore],
    ["followCoreEmpty", followCoreEmpty],
    ["followCoreNoRepo", followCoreNoRepo],
  ])("%s parses with the follow core schema", (_name, value) => {
    expect(followCoreSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    ["followCi", followCi],
    ["followCiPermission", followCiPermission],
  ])("%s parses with the CI schema", (_name, value) => {
    expect(followCiSchema.safeParse(value).success).toBe(true);
  });

  it("followVersions parses with the versions schema", () => {
    expect(followVersionsSchema.safeParse(followVersions).success).toBe(true);
  });

  it("a fixture missing a panel fails the schema", () => {
    const { milestones: _omit, ...broken } = followCore;
    expect(followCoreSchema.safeParse(broken).success).toBe(false);
  });

  it("covers every status family the Follow screen has to show", () => {
    const runs = new Set(followCore.runs.map((r) => r.status));
    for (const s of ["awaitingInput", "active", "complete", "error", "pending"] as const) expect(runs).toContain(s);
    const units = new Set(followCore.plans.flatMap((p) => p.units.map((u) => u.state)));
    for (const s of ["running", "in_review", "done", "queued", "not_imported", "dropped"] as const) expect(units).toContain(s);
    const ci = new Set(followCi.pulls.map((p) => p.state));
    for (const s of ["passing", "failing", "pending"] as const) expect(ci).toContain(s);
  });

  it("keeps CI rows aligned to the pull requests", () => {
    const prs = followCore.pullRequests.map((p) => `${p.repo}#${p.number}`).sort();
    expect(followCi.pulls.map((p) => `${p.repo}#${p.number}`).sort()).toEqual(prs);
  });

  it("sidebar and overview badge counts agree", () => {
    for (const row of overviewRows) {
      const side = sidebarProjects.find((p) => p.id === row.id);
      expect(side && { waiting: side.waiting, live: side.live }).toEqual({ waiting: row.waiting, live: row.live });
    }
  });

  it("uses only invented hosts and github.com links", () => {
    const urls = JSON.stringify([followCore, followVersions]).match(/https?:\/\/[^"\s]+/g) ?? [];
    for (const u of urls) expect(new URL(u).host).toBe("github.com");
  });

  it("keeps the screenshot script slug list in step with MOCK_SCREENS", () => {
    const src = readFileSync(new URL("../../../tools/e2e/scripts/shoot-mocks.mjs", import.meta.url), "utf8");
    const block = /MOCK_SLUGS = \[([\s\S]*?)\];/.exec(src)?.[1] ?? "";
    const slugs = [...block.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);
    expect(slugs).toEqual(MOCK_SCREENS.map((s) => s.slug));
  });

  it("registers every screen slug exactly once", () => {
    const slugs = MOCK_SCREENS.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(isMockScreen("follow")).toBe(true);
    expect(isMockScreen("nope")).toBe(false);
  });
});
