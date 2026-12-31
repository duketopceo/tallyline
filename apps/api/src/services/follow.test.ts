import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, pool } from "../db/client.js";
import { agentSessions, issueExternalRefs, issues, planImports, projectMilestones, projects } from "../db/schema.js";
import { fixture, replay } from "../../test/github-replay.js";
import {
  bindRepo,
  importPlan,
  issueOfUnit,
  mkElicitation,
  mkPrRef,
  mkSession,
  PLAN_PATH,
  REPO,
  THREE,
} from "../../test/follow-seed.js";
import { mkIssue, mkProject, seedTenant, type Tenant } from "../../test/tenants.js";
import { settleBackground } from "./background.js";
import { clock } from "./clock.js";
import { followCi, followCore, followVersions, setGithubReadsForTests } from "./follow.js";
import { createGithubReads } from "./github-reads.js";
import { parsePlanRefId, planRefId, planRefPrefix } from "./plan-import.js";

// Follow read model. Real Postgres; GitHub is replayed from recorded JSON.

let A: Tenant;
const minutesAgo = (m: number) => new Date(clock.ms() - m * 60_000);

// a fresh tenant per test: plan refs are unique per workspace, so a shared
// plan path would move issues between tests
beforeEach(async () => {
  A = await seedTenant("follow-a", "FLA");
});

afterEach(() => {
  vi.restoreAllMocks();
  setGithubReadsForTests(null);
});

const unitsOf = (core: Awaited<ReturnType<typeof followCore>>, path = PLAN_PATH) =>
  Object.fromEntries(core.plans.find((p) => p.path === path)!.units.map((u) => [u.id, u]));

describe("core read: plans, runs and pull requests", () => {
  it("a plan with 3 units, one active session and one merged PR reports U1 queued, U2 running with the run, PR linked to U2", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const u2 = await issueOfUnit(A, "U2");
    await db.update(issues).set({ state: "in_progress" }).where(eq(issues.id, u2.id));
    const prUrl = `https://github.com/${REPO}/pull/112`;
    const s = await mkSession(A, u2.id, { status: "active", pullRequests: [prUrl] });
    await mkPrRef(A, u2.id, REPO, 112, { title: "feat(export): csv writer", state: "merged" });

    const core = await followCore(A.ws.id, p.id);
    const units = unitsOf(core);
    expect(units.U1).toMatchObject({ state: "queued", liveRunId: null });
    expect(units.U2).toMatchObject({ state: "running", liveRunId: s.id, issueKey: u2.key });
    expect(units.U3!.state).toBe("queued");
    expect(core.plans[0]!.units.map((u) => u.id)).toEqual(["U1", "U2", "U3"]);
    expect(core.runs).toHaveLength(1);
    expect(core.runs[0]).toMatchObject({ id: s.id, group: "live", planPath: PLAN_PATH, unitId: "U2", stuck: false });
    expect(core.pullRequests).toEqual([
      { repo: REPO, number: 112, title: "feat(export): csv writer", state: "merged", url: prUrl, planPath: PLAN_PATH, unitId: "U2", runIds: [s.id] },
    ]);
  });

  it("scopes pull requests by plan and unit id when two plans share a unit id", async () => {
    const p = await mkProject(A);
    const otherPath = "docs/plans/mobile-export-plan.md";
    await importPlan(A, p.id, THREE);
    await importPlan(A, p.id, THREE, { path: otherPath });
    const u2a = await issueOfUnit(A, "U2");
    const u2b = await issueOfUnit(A, "U2", otherPath);
    await mkSession(A, u2a.id, { pullRequests: [`https://github.com/${REPO}/pull/112`] });
    await mkSession(A, u2b.id, { pullRequests: [`https://github.com/${REPO}/pull/212`] });

    const core = await followCore(A.ws.id, p.id);
    expect(core.pullRequests.map((x) => [x.number, x.planPath, x.unitId])).toEqual([
      [212, otherPath, "U2"],
      [112, PLAN_PATH, "U2"],
    ]);
  });

  it("lists repo-sync plan_pr evidence as merged PRs, once when a github_pr link names the same PR", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const u1 = await issueOfUnit(A, "U1");
    const u2 = await issueOfUnit(A, "U2");
    const mkPlanPr = (issueId: string, number: number) =>
      db.insert(issueExternalRefs).values({
        workspaceId: A.ws.id,
        issueId,
        system: "plan_pr",
        externalId: `${REPO}#${number}:${issueId}`,
        url: `https://github.com/${REPO}/pull/${number}`,
        meta: { via: "repo_sync", repo: REPO, number, mergeSha: null, mergedAt: "2026-12-01T00:00:00.000Z" },
      });
    await mkPlanPr(u1.id, 201);
    await mkPlanPr(u2.id, 202);
    await mkPrRef(A, u2.id, REPO, 202, { title: "feat: two", state: "merged" });
    const core = await followCore(A.ws.id, p.id);
    expect(core.pullRequests.map((x) => [x.number, x.state, x.unitId])).toEqual([
      [202, "merged", "U2"],
      [201, "merged", "U1"],
    ]);
  });

  it("AE4: a session on an issue no plan imported is under runsOutsidePlan", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const loose = await mkIssue(A, { projectId: p.id, state: "in_progress" });
    const s = await mkSession(A, loose.id);
    const core = await followCore(A.ws.id, p.id);
    expect(core.runsOutsidePlan).toEqual([s.id]);
    expect(core.runs[0]).toMatchObject({ planPath: null, unitId: null, issueKey: loose.key });
  });

  it("AE3: a unit in an earlier import and absent from the latest is removed_from_plan, with the latest sha", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE, { sha: "1111111" });
    await importPlan(A, p.id, THREE.slice(0, 2), { sha: "2222222" });
    const core = await followCore(A.ws.id, p.id);
    const plan = core.plans[0]!;
    expect(plan.latestImport?.sha).toBe("2222222");
    expect(plan.latestImport?.importedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(unitsOf(core).U3).toMatchObject({ state: "removed_from_plan", title: expect.stringContaining("Reconciliation job") });
    expect(unitsOf(core).U1!.state).toBe("queued");
    expect(await db.select().from(planImports).where(eq(planImports.projectId, p.id))).toHaveLength(2);
  });

  it("a unit the latest import lists but no issue carries is not_imported", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const u3 = await issueOfUnit(A, "U3");
    await db.delete(issues).where(eq(issues.id, u3.id));
    const core = await followCore(A.ws.id, p.id);
    expect(unitsOf(core).U3).toMatchObject({ state: "not_imported", issueKey: null });
  });

  it("a plan unit whose issue moved to another project keeps the issue's state and marks movedTo", async () => {
    const p = await mkProject(A);
    const other = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const u2 = await issueOfUnit(A, "U2");
    await db.update(issues).set({ projectId: other.id, state: "in_review" }).where(eq(issues.id, u2.id));
    const [otherRow] = await db.select().from(projects).where(eq(projects.id, other.id));
    const core = await followCore(A.ws.id, p.id);
    expect(unitsOf(core).U2).toMatchObject({ state: "in_review", movedTo: otherRow!.name, issueKey: u2.key });
    expect(unitsOf(core).U1!.movedTo).toBeNull();
  });

  it("maps every issue state to a unit state, canceled and duplicate to dropped", async () => {
    const p = await mkProject(A);
    const units: [string, string][] = ["triage", "backlog", "todo", "in_progress", "in_review", "done", "canceled", "duplicate"].map((_, i) => [`U${i + 1}`, `Unit ${i + 1}`]);
    await importPlan(A, p.id, units);
    const states = ["triage", "backlog", "todo", "in_progress", "in_review", "done", "canceled", "duplicate"] as const;
    for (const [i, state] of states.entries()) {
      const issue = await issueOfUnit(A, `U${i + 1}`);
      await db.update(issues).set({ state }).where(eq(issues.id, issue.id));
    }
    const got = Object.values(unitsOf(await followCore(A.ws.id, p.id))).map((u) => u.state);
    expect(got).toEqual(["triage", "queued", "queued", "running", "in_review", "done", "dropped", "dropped"]);
  });

  it("AE1: an awaitingInput session is pinned first with its question, null without one", async () => {
    const p = await mkProject(A);
    const withQ = await mkIssue(A, { projectId: p.id });
    const without = await mkIssue(A, { projectId: p.id });
    const live = await mkIssue(A, { projectId: p.id });
    const asked = await mkSession(A, withQ.id, { status: "awaitingInput", lastActivityAt: minutesAgo(5) });
    await mkElicitation(A, asked.id, "Keep failed rows for 7 or 30 days?");
    await mkElicitation(A, asked.id, "Which retention should I use?");
    const silent = await mkSession(A, without.id, { status: "awaitingInput", lastActivityAt: minutesAgo(9) });
    const running = await mkSession(A, live.id, { status: "active", lastActivityAt: minutesAgo(1) });
    const core = await followCore(A.ws.id, p.id);
    expect(core.runs.map((r) => [r.id, r.group])).toEqual([
      [asked.id, "pinned"],
      [silent.id, "pinned"],
      [running.id, "live"],
    ]);
    expect(core.runs[0]!.question).toBe("Which retention should I use?");
    expect(core.runs[1]!.question).toBeNull();
    expect(core.runs[2]!.question).toBeNull();
  });

  it("flags a pending session older than 15 minutes as stuck, and drops a complete one older than 24 hours from recent", async () => {
    const p = await mkProject(A);
    const mk = () => mkIssue(A, { projectId: p.id });
    const fresh = await mkSession(A, (await mk()).id, { status: "pending", lastActivityAt: null, createdAt: minutesAgo(5) });
    const stuck = await mkSession(A, (await mk()).id, { status: "pending", lastActivityAt: null, createdAt: minutesAgo(16) });
    const recent = await mkSession(A, (await mk()).id, { status: "complete", endedAt: minutesAgo(120), lastActivityAt: minutesAgo(120), createdAt: minutesAgo(180) });
    const old = await mkSession(A, (await mk()).id, { status: "complete", endedAt: minutesAgo(25 * 60), lastActivityAt: minutesAgo(25 * 60), createdAt: minutesAgo(26 * 60) });
    const oldLive = await mkSession(A, (await mk()).id, { status: "active", lastActivityAt: minutesAgo(30 * 60), createdAt: minutesAgo(31 * 60) });
    const core = await followCore(A.ws.id, p.id);
    const byId = new Map(core.runs.map((r) => [r.id, r]));
    expect(byId.get(fresh.id)).toMatchObject({ group: "live", stuck: false });
    expect(byId.get(stuck.id)).toMatchObject({ group: "live", stuck: true });
    expect(byId.get(recent.id)!.group).toBe("recent");
    expect(byId.has(old.id)).toBe(false);
    expect(byId.get(oldLive.id)!.group).toBe("live");
    expect(core.runs.map((r) => r.group)).toEqual(["live", "live", "live", "recent"]);
  });

  it("an import predating plan_imports returns ref-only status and latestImport null", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE);
    const u1 = await issueOfUnit(A, "U1");
    await db.update(issues).set({ state: "done" }).where(eq(issues.id, u1.id));
    await db.delete(planImports).where(eq(planImports.projectId, p.id));
    const core = await followCore(A.ws.id, p.id);
    expect(core.plans[0]).toMatchObject({ path: PLAN_PATH, latestImport: null });
    expect(core.plans[0]!.units.map((u) => [u.id, u.state])).toEqual([
      ["U1", "done"],
      ["U2", "queued"],
      ["U3", "queued"],
    ]);
  });

  it("applying a plan import writes one plan_imports row with the sha and unit list, a dry run writes none", async () => {
    const p = await mkProject(A);
    await importPlan(A, p.id, THREE, { sha: "9999999", mode: "dry_run" });
    expect(await db.select().from(planImports).where(eq(planImports.projectId, p.id))).toHaveLength(0);
    await importPlan(A, p.id, THREE, { sha: "9999999" });
    const rows = await db.select().from(planImports).where(eq(planImports.projectId, p.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ workspaceId: A.ws.id, repo: REPO, path: PLAN_PATH, sha: "9999999" });
    expect(rows[0]!.units.map((u) => u.id)).toEqual(["U1", "U2", "U3"]);
  });

  it("milestones carry progress and the current phase is the first incomplete by target date", async () => {
    const p = await mkProject(A);
    const mk = async (title: string, targetDate: Date | null, done = false) => {
      const [m] = await db.insert(projectMilestones).values({ workspaceId: A.ws.id, projectId: p.id, title, targetDate, done }).returning();
      return m!;
    };
    await mk("Shipped", new Date("2026-01-01T00:00:00Z"), true);
    const later = await mk("Later", new Date("2026-03-01T00:00:00Z"));
    const next = await mk("Next", new Date("2026-02-01T00:00:00Z"));
    await mkIssue(A, { projectId: p.id, milestoneId: next.id, state: "done" });
    await mkIssue(A, { projectId: p.id, milestoneId: next.id, state: "todo" });
    await mkIssue(A, { projectId: p.id, milestoneId: next.id, state: "canceled" });
    const core = await followCore(A.ws.id, p.id);
    expect(core.currentMilestoneId).toBe(next.id);
    expect(core.milestones.find((m) => m.id === next.id)).toMatchObject({ targetDate: "2026-02-01", progress: { done: 1, total: 2 } });
    expect(core.milestones.find((m) => m.id === later.id)!.progress).toEqual({ done: 0, total: 0 });
  });
});

describe("security and tenancy", () => {
  it("drops javascript: and non-GitHub pull request URLs from the core read", async () => {
    const p = await mkProject(A);
    const issue = await mkIssue(A, { projectId: p.id });
    await mkSession(A, issue.id, {
      pullRequests: [
        "javascript:alert(1)",
        "https://evil.example/acme-labs/harbor-ledger/pull/9",
        "https://github.com.evil.example/a/b/pull/9",
        `https://github.com/${REPO}/pull/7`,
      ],
    });
    const core = await followCore(A.ws.id, p.id);
    expect(core.pullRequests.map((x) => x.url)).toEqual([`https://github.com/${REPO}/pull/7`]);
    expect(JSON.stringify(core)).not.toContain("javascript:");
    expect(JSON.stringify(core)).not.toContain("evil.example");
  });

  it("a PR on a repo not bound to the project triggers no GitHub fetch", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id);
    const issue = await mkIssue(A, { projectId: p.id });
    await mkSession(A, issue.id, { pullRequests: ["https://github.com/someone-else/other-repo/pull/5"] });
    const http = replay([{ match: /.*/, body: fixture("check_runs_passing") }]);
    setGithubReadsForTests(createGithubReads({ fetch: http.fetch, now: () => clock.ms(), token: async () => "t" }));
    const ci = await followCi(A.ws.id, p.id);
    expect(ci).toMatchObject({ state: "ok", items: [] });
    expect(http.calls).toHaveLength(0);
    expect((await followCore(A.ws.id, p.id)).pullRequests).toHaveLength(1);
  });

  it("binds only enabled repos that have an installation", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id, "acme-labs/enabled");
    await bindRepo(A, p.id, "acme-labs/disabled", { enabled: false });
    await bindRepo(A, p.id, "acme-labs/manual", { installationId: null });
    const other = await mkProject(A);
    await bindRepo(A, other.id, "acme-labs/elsewhere");
    expect((await followCore(A.ws.id, p.id)).repos).toEqual([{ repo: "acme-labs/enabled", installationBound: true }]);
  });

  it("does not return another workspace's project, runs or plans", async () => {
    const B = await seedTenant("follow-b", "FLB");
    const pb = await mkProject(B);
    await importPlan(B, pb.id, THREE);
    const issue = await issueOfUnit(B, "U1");
    await mkSession(B, issue.id);
    await expect(followCore(A.ws.id, pb.id)).rejects.toMatchObject({ status: 404 });
    await expect(followCi(A.ws.id, pb.id)).rejects.toMatchObject({ status: 404 });
    await expect(followVersions(A.ws.id, pb.id)).rejects.toMatchObject({ status: 404 });
    await expect(followCore(A.ws.id, "not-a-uuid")).rejects.toMatchObject({ status: 404 });
    const own = await mkProject(A);
    const core = await followCore(A.ws.id, own.id);
    expect(core.plans).toEqual([]);
    expect(core.runs).toEqual([]);
  });

  it("keeps the same query count for 1 plan and for 20", async () => {
    const t = await seedTenant("follow-qc", "FLQ");
    const p = await mkProject(t);
    await bindRepo(t, p.id);
    const count = async () => {
      await settleBackground(); // plan imports queue deliveries in the background
      const spy = vi.spyOn(pool, "query");
      const core = await followCore(t.ws.id, p.id);
      const n = spy.mock.calls.length;
      spy.mockRestore();
      return { n, core };
    };
    await importPlan(t, p.id, THREE, { path: "docs/plans/plan-00.md" });
    const issue = await issueOfUnit(t, "U1", "docs/plans/plan-00.md");
    await mkSession(t, issue.id, { status: "awaitingInput" });
    const one = await count();
    for (let i = 1; i < 20; i++) {
      const path = `docs/plans/plan-${String(i).padStart(2, "0")}.md`;
      await importPlan(t, p.id, THREE, { path });
      const iss = await issueOfUnit(t, "U2", path);
      await mkSession(t, iss.id, { pullRequests: [`https://github.com/${REPO}/pull/${100 + i}`] });
    }
    const many = await count();
    expect(one.core.plans).toHaveLength(1);
    expect(many.core.plans).toHaveLength(20);
    expect(many.core.runs).toHaveLength(20);
    expect(many.n).toBe(one.n);
    expect(one.n).toBeLessThanOrEqual(10);
  });
});

describe("query counts of the GitHub-backed endpoints", () => {
  it("followCi and followVersions issue the same number of statements for 1 and for 20 PR-bearing plans", async () => {
    const t = await seedTenant("follow-qc2", "FQ2");
    const p = await mkProject(t);
    await bindRepo(t, p.id);
    const http = replay([
      { match: /\/pulls\/\d+$/, body: fixture("pull_head") },
      { match: /\/check-runs/, body: fixture("check_runs_passing") },
      { match: /\/releases\?/, body: fixture("releases") },
    ]);
    const count = async (fn: () => Promise<unknown>) => {
      setGithubReadsForTests(createGithubReads({ fetch: http.fetch, now: () => clock.ms(), token: async () => "t" }));
      await settleBackground(); // plan imports queue deliveries in the background
      const spy = vi.spyOn(pool, "query");
      await fn();
      const n = spy.mock.calls.length;
      spy.mockRestore();
      return n;
    };
    const measure = async () => ({
      ci: await count(() => followCi(t.ws.id, p.id)),
      versions: await count(() => followVersions(t.ws.id, p.id)),
    });
    await importPlan(t, p.id, THREE, { path: "docs/plans/plan-00.md" });
    await mkSession(t, (await issueOfUnit(t, "U1", "docs/plans/plan-00.md")).id, { pullRequests: [`https://github.com/${REPO}/pull/100`] });
    const one = await measure();
    for (let i = 1; i < 20; i++) {
      const path = `docs/plans/plan-${String(i).padStart(2, "0")}.md`;
      await importPlan(t, p.id, THREE, { path });
      await mkSession(t, (await issueOfUnit(t, "U1", path)).id, { pullRequests: [`https://github.com/${REPO}/pull/${100 + i}`] });
    }
    const many = await measure();
    expect(many).toEqual(one);
  });
});

describe("plan ref ids", () => {
  it("round-trips the id the import writes, including a path with a colon", () => {
    for (const path of ["docs/plans/a.md", "docs/plans/2026-01-01: odd.md"]) {
      const id = planRefId("acme-labs/x", path, "U12");
      expect(parsePlanRefId(id)).toEqual({ repo: "acme-labs/x", path, unitId: "U12" });
      expect(id.startsWith(planRefPrefix("acme-labs/x", path))).toBe(true);
    }
    expect(parsePlanRefId("no-colons")).toBeNull();
  });
});

describe("GitHub-backed reads through the project", () => {
  const wire = () => {
    const http = replay([
      { match: /\/pulls\/\d+$/, body: fixture("pull_head") },
      { match: /\/check-runs/, body: fixture("check_runs_passing") },
      { match: /\/releases\?/, body: fixture("releases") },
    ]);
    setGithubReadsForTests(createGithubReads({ fetch: http.fetch, now: () => clock.ms(), token: async () => "t" }));
    return http;
  };

  it("AE6: a project with no bound repo has repos [] and no-repo CI and versions", async () => {
    const p = await mkProject(A);
    const issue = await mkIssue(A, { projectId: p.id });
    await mkSession(A, issue.id, { pullRequests: [`https://github.com/${REPO}/pull/3`] });
    const http = wire();
    const core = await followCore(A.ws.id, p.id);
    expect(core.repos).toEqual([]);
    expect(core.pullRequests).toHaveLength(1);
    expect(await followCi(A.ws.id, p.id)).toEqual({ state: "no-repo", asOf: null, items: [], message: null });
    expect(await followVersions(A.ws.id, p.id)).toEqual({ state: "no-repo", asOf: null, items: [], message: null });
    expect(http.calls).toHaveLength(0);
  });

  it("reads CI for the PRs of the project's issues and sessions on bound repos", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id);
    const issue = await mkIssue(A, { projectId: p.id });
    await mkPrRef(A, issue.id, REPO, 118, { title: "x", state: "open" });
    await mkSession(A, issue.id, { pullRequests: [`https://github.com/${REPO}/pull/118`, `https://github.com/${REPO}/pull/119`] });
    wire();
    const ci = await followCi(A.ws.id, p.id);
    expect(ci.state).toBe("ok");
    expect(ci.items.map((i) => [i.number, i.state]).sort()).toEqual([[118, "passing"], [119, "passing"]]);
  });

  it("AE2: a permission 403 yields unavailable/permission and no second fetch for the repo's next PR", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id);
    const issue = await mkIssue(A, { projectId: p.id });
    await mkSession(A, issue.id, { pullRequests: [`https://github.com/${REPO}/pull/118`, `https://github.com/${REPO}/pull/119`] });
    const http = replay([
      { match: /\/pulls\/\d+$/, body: fixture("pull_head") },
      { match: /\/check-runs/, status: 403, body: fixture("forbidden_checks") },
    ]);
    setGithubReadsForTests(createGithubReads({ fetch: http.fetch, now: () => clock.ms(), token: async () => "t" }));
    const ci = await followCi(A.ws.id, p.id);
    expect(ci.items.every((i) => i.state === "unavailable" && i.reason === "permission")).toBe(true);
    expect(ci.items).toHaveLength(2);
    expect(http.calls).toHaveLength(2);
    // the core read is untouched by the GitHub failure
    expect((await followCore(A.ws.id, p.id)).pullRequests).toHaveLength(2);
  });

  it("two workspaces binding the same repo name with different installations never share a cache entry", async () => {
    const B = await seedTenant("follow-b2", "FB2");
    const pa = await mkProject(A);
    const pb = await mkProject(B);
    await bindRepo(A, pa.id);
    await bindRepo(B, pb.id);
    for (const [t, p] of [[A, pa], [B, pb]] as const) {
      const issue = await mkIssue(t, { projectId: p.id });
      await mkSession(t, issue.id, { pullRequests: [`https://github.com/${REPO}/pull/118`] });
    }
    const http = wire();
    await followCi(A.ws.id, pa.id);
    await followCi(B.ws.id, pb.id);
    expect(http.calls.filter((c) => /check-runs/.test(c.url))).toHaveLength(2);
  });

  it("serves versions with the v* series first", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id);
    wire();
    const v = await followVersions(A.ws.id, p.id);
    expect(v.state).toBe("ok");
    expect(v.items[0]!.series).toBe("v");
  });

  it("returns an error state, not a throw, when GitHub reads blow up", async () => {
    const p = await mkProject(A);
    await bindRepo(A, p.id);
    setGithubReadsForTests({
      ci: async () => {
        throw new Error("boom");
      },
      versions: async () => {
        throw new Error("boom");
      },
      clear: () => undefined,
    });
    expect((await followCi(A.ws.id, p.id)).state).toBe("error");
    expect((await followVersions(A.ws.id, p.id)).state).toBe("error");
  });
});

describe("session rows", () => {
  it("only reads sessions of the project's issues", async () => {
    const p = await mkProject(A);
    const q = await mkProject(A);
    const mine = await mkIssue(A, { projectId: p.id });
    const theirs = await mkIssue(A, { projectId: q.id });
    const s = await mkSession(A, mine.id);
    await mkSession(A, theirs.id);
    const core = await followCore(A.ws.id, p.id);
    expect(core.runs.map((r) => r.id)).toEqual([s.id]);
    expect(await db.select().from(agentSessions).where(eq(agentSessions.issueId, theirs.id))).toHaveLength(1);
  });
});
