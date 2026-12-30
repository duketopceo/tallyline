import { describe, expect, it } from "vitest";
import {
  followCiSchema,
  followCoreSchema,
  followPullRequestSchema,
  followVersionsSchema,
} from "./follow.js";

const core = {
  project: { id: "p1", name: "Harbor Ledger" },
  plans: [],
  runs: [],
  runsOutsidePlan: [],
  pullRequests: [],
  milestones: [],
  currentMilestoneId: null,
  repos: [],
  generatedAt: "2026-01-05T10:00:00.000Z",
};

describe("follow schemas", () => {
  it("accepts an empty core read", () => {
    expect(followCoreSchema.safeParse(core).success).toBe(true);
  });

  it("rejects a core read that is missing a panel", () => {
    const { milestones: _omit, ...rest } = core;
    expect(followCoreSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects a pull request outside github.com", () => {
    const pr = {
      repo: "acme-labs/harbor-ledger",
      number: 3,
      title: "Fix retry",
      state: "open",
      url: "https://example.test/acme-labs/harbor-ledger/pull/3",
      planPath: null,
      unitId: null,
      runIds: [],
    };
    expect(followPullRequestSchema.safeParse(pr).success).toBe(false);
    expect(followPullRequestSchema.safeParse({ ...pr, url: "https://github.com/acme-labs/harbor-ledger/pull/3" }).success).toBe(true);
    const { planPath: _planPath, ...withoutPlan } = pr;
    expect(followPullRequestSchema.safeParse(withoutPlan).success).toBe(false);
    expect(followPullRequestSchema.safeParse({ ...pr, url: "https://github.com/acme-labs/harbor-ledger/pull/3", planPath: "docs/plans/x.md" }).success).toBe(true);
  });

  it("rejects an unknown CI state", () => {
    expect(followCiSchema.safeParse({ state: "ok", asOf: null, items: [{ repo: "a/b", number: 1, state: "green", reason: null, asOf: null }], message: null }).success).toBe(false);
  });

  it("accepts the hyphenated endpoint and CI states and a permission reason", () => {
    const ci = {
      state: "no-repo",
      asOf: null,
      items: [
        { repo: "a/b", number: 1, state: "unavailable", reason: "permission", asOf: null },
        { repo: "a/b", number: 2, state: "no-checks", reason: null, asOf: "2026-01-05T10:00:00.000Z" },
      ],
      message: null,
    };
    expect(followCiSchema.safeParse(ci).success).toBe(true);
    expect(followCiSchema.safeParse({ ...ci, state: "no_repo" }).success).toBe(false);
  });

  it("accepts the two extra unit states and a plan with no import record", () => {
    const plan = {
      path: "docs/plans/x.md",
      title: "x",
      repo: "a/b",
      latestImport: null,
      units: ["not_imported", "removed_from_plan"].map((state, i) => ({
        id: `U${i}`,
        title: "t",
        state,
        issueKey: null,
        phase: null,
        liveRunId: null,
        movedTo: null,
      })),
    };
    expect(followCoreSchema.safeParse({ ...core, plans: [plan] }).success).toBe(true);
  });

  it("requires a message-bearing versions envelope", () => {
    expect(followVersionsSchema.safeParse({ state: "ok", asOf: null, items: [] }).success).toBe(false);
    expect(followVersionsSchema.safeParse({ state: "ok", asOf: null, items: [], message: null }).success).toBe(true);
  });
});
