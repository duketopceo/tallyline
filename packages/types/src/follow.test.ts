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
  pullRequests: [],
  milestones: [],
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
      unitId: null,
      runIds: [],
    };
    expect(followPullRequestSchema.safeParse(pr).success).toBe(false);
    expect(followPullRequestSchema.safeParse({ ...pr, url: "https://github.com/acme-labs/harbor-ledger/pull/3" }).success).toBe(true);
  });

  it("rejects an unknown CI state", () => {
    expect(followCiSchema.safeParse({ state: "ok", pulls: [{ repo: "a/b", number: 1, state: "green", asOf: null }], message: null }).success).toBe(false);
  });

  it("requires a message-bearing versions envelope", () => {
    expect(followVersionsSchema.safeParse({ state: "ok", versions: [] }).success).toBe(false);
  });
});
