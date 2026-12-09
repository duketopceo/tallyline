import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, pool } from "../db/client.js";
import { githubRepos, repoPlanSources, workspaces } from "../db/schema.js";
import { app } from "../index.js";
import { resetClock, setClock } from "../services/clock.js";
import { PENDING_RESYNC } from "../services/repo-sync-sweep.js";
import { syncRepo, type RepoSyncDeps } from "../services/repo-sync.js";
import { fakeRepo, mergedPr, type FakeRepo } from "../../test/fake-repo-reads.js";
import { newSession, seedTenant, type Tenant } from "../../test/tenants.js";

// Per-repo sync status and the repo list sync fields. Real Postgres; the only
// fake is the GitHub reads object that syncRepo is given.

const REPO = "duketopceo/kate";
const X = "docs/plans/2026-12-01-1000-feat-x-plan.md";
const L = "docs/plans/2026-12-02-1000-feat-landed-plan.md";
const NOW = "2026-12-05T00:00:00.000Z";

const xPlan = (units: string) =>
  [
    "---",
    "title: X plan",
    "---",
    "",
    "# X plan",
    "",
    "## Requirements",
    "",
    "- [x] R1. Must do one",
    "- R2. Must do two",
    "",
    "## Implementation Units",
    "",
    units,
    "",
  ].join("\n");

const X_UNITS = [
  "- [x] **U1 Checked unit**",
  "  Goal of U1.",
  "- [ ] **U2 Open unit**",
  "  Goal of U2.",
  "- [ ] **U3 Merged unit**",
  "  Goal of U3.",
].join("\n");

const LANDED = ["---", "title: Landed plan", "status: landed", "---", "", "# Landed plan", "", "- [ ] **U1 Shipped unit**", "  Goal.", ""].join("\n");

interface Item {
  id: string;
  issueId: string;
  issueKey: string;
  title: string;
  state: string;
  evidence: { source: string; prNumber?: number; mergeSha?: string; mergedAt?: string };
}
interface PlanView {
  path: string;
  kind: string;
  scope: string;
  title: string | null;
  status: string | null;
  milestoneId: string | null;
  removedAt: string | null;
  warnings: string[];
  units: { done: number; total: number };
  requirements: { done: number; total: number };
  items?: Item[];
}
interface StatusView {
  repo: string;
  status: string;
  lastSyncedSha: string | null;
  syncedAt: string | null;
  errorCode: string | null;
  stale: boolean;
  projectId: string | null;
  plans: PlanView[];
}

let t: Tenant;
let fake: FakeRepo;
let repoId: string;
let deps: RepoSyncDeps;
let cookie: string;

const ws = (tenant: Tenant = t) => `/v1/workspaces/${tenant.ws.slug}`;
const call = async (path: string, headers: Record<string, string> = { cookie }) => {
  const res = await app.fetch(new Request(`http://api.test${path}`, { headers }));
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* not json */
  }
  return { status: res.status, json, text };
};
const status = async (detail?: string, id = repoId, tenant = t, headers?: Record<string, string>) => {
  const r = await call(`${ws(tenant)}/github/repos/${id}/status${detail ? `?detail=${detail}` : ""}`, headers);
  return { ...r, view: r.json as unknown as StatusView };
};

async function seedRepo(tenant: Tenant, over: Partial<typeof githubRepos.$inferInsert> = {}) {
  const [row] = await db
    .insert(githubRepos)
    .values({
      workspaceId: tenant.ws.id,
      installationId: 4242,
      repoId: 99,
      fullName: REPO,
      teamId: tenant.team.id,
      enabled: true,
      syncEnabled: true,
      syncStatus: "never_synced",
      ...over,
    })
    .returning();
  return row!;
}

beforeEach(async () => {
  t = await seedTenant("rss", "RSS");
  cookie = `tly_session=${await newSession(t, "member")}`;
  fake = fakeRepo({ [X]: xPlan(X_UNITS), [L]: LANDED });
  fake.prs = [mergedPr({ number: 40, title: "feat: thing (U3)", body: `touches ${X}`, mergedAt: "2026-12-03T00:00:00.000Z", mergeCommitSha: "40".padEnd(40, "d") })];
  fake.prFiles.set(40, [X]);
  repoId = (await seedRepo(t)).id;
  setClock(() => Date.parse(NOW));
  deps = { reads: fake.reads, clock: { ms: () => Date.parse(NOW), now: () => new Date(NOW) } };
});

afterEach(() => {
  resetClock();
  vi.restoreAllMocks();
});

const sync = (workspaceId = t.ws.id, id = repoId) => syncRepo(deps, { workspaceId, repoId: id });
const setRepo = (patch: Partial<typeof githubRepos.$inferInsert>, id = repoId) =>
  db.update(githubRepos).set(patch).where(eq(githubRepos.id, id));

describe("GET /github/repos/:repoId/status", () => {
  it("distinguishes disabled, never synced, syncing, ok, no sources, failed and rate limited", async () => {
    // never synced: enabled and waiting for the first sweep
    let r = await status();
    expect(r.status).toBe(200);
    expect(r.view).toMatchObject({ repo: REPO, status: "never_synced", lastSyncedSha: null, syncedAt: null, errorCode: null, plans: [] });

    // syncing: a live lease
    await setRepo({ syncStatus: "syncing", nextSyncAt: new Date(Date.parse(NOW) + 10 * 60_000) });
    r = await status();
    expect(r.view.status).toBe("syncing");
    expect(r.view.stale).toBe(false);

    // ok
    await setRepo({ syncStatus: "never_synced", nextSyncAt: null });
    expect((await sync()).status).toBe("ok");
    r = await status();
    expect(r.view).toMatchObject({ status: "ok", lastSyncedSha: "a".repeat(40), errorCode: null, stale: false });
    expect(r.view.syncedAt).toBe(NOW);
    expect(r.view.projectId).toEqual(expect.any(String));

    // failed
    fake.failWith = { ok: false, reason: "error", status: 502 };
    expect((await sync()).status).toBe("failed");
    r = await status();
    expect(r.view).toMatchObject({ status: "failed", errorCode: "github_502" });

    // rate limited
    fake.failWith = { ok: false, reason: "rate_limited", resetAt: "2026-12-09T00:00:00.000Z" };
    expect((await sync()).status).toBe("rate_limited");
    r = await status();
    expect(r.view).toMatchObject({ status: "rate_limited", errorCode: "rate_limited", stale: false });

    // disabled wins over whatever the last run left behind
    await setRepo({ syncEnabled: false, syncStatus: "disabled", syncErrorCode: null, nextSyncAt: null });
    r = await status();
    expect(r.view).toMatchObject({ status: "disabled", stale: false });

    // no sources: a repo with no plan files and no roadmap
    const empty = await seedTenant("rss-empty", "RSE");
    const emptyRepo = await seedRepo(empty);
    const emptyFake = fakeRepo({});
    const res = await syncRepo(
      { reads: emptyFake.reads, clock: deps.clock },
      { workspaceId: empty.ws.id, repoId: emptyRepo.id },
    );
    expect(res.status).toBe("no_sources");
    const emptyCookie = `tly_session=${await newSession(empty, "member")}`;
    const er = await status(undefined, emptyRepo.id, empty, { cookie: emptyCookie });
    expect(er.view).toMatchObject({ status: "no_sources", plans: [] });
  });

  it("reports stale when a sync is pending or a backoff has elapsed, never exposing the marker", async () => {
    await sync();
    await setRepo({ pendingSha: PENDING_RESYNC });
    let r = await status();
    expect(r.view.stale).toBe(true);
    expect(r.text).not.toContain(PENDING_RESYNC);

    await setRepo({ pendingSha: null, syncStatus: "failed", syncErrorCode: "github_502", nextSyncAt: new Date(Date.parse(NOW) - 1000) });
    r = await status();
    expect(r.view.stale).toBe(true);
  });

  it("summary lists plans with scope, status, milestone, counts and warnings, and omits items", async () => {
    await sync();
    const r = await status();
    expect(r.view.plans.map((p) => p.path)).toEqual([X, L]);
    const [x, landed] = r.view.plans;
    expect(x).toMatchObject({
      kind: "plan",
      scope: "X",
      title: "X plan",
      removedAt: null,
      units: { done: 2, total: 3 },
      requirements: { done: 1, total: 2 },
    });
    expect(x!.milestoneId).toEqual(expect.any(String));
    expect(Array.isArray(x!.warnings)).toBe(true);
    expect(landed).toMatchObject({ status: "landed", units: { done: 1, total: 1 }, requirements: { done: 0, total: 0 } });
    for (const p of r.view.plans) expect("items" in p).toBe(false);
    expect((await status("summary")).view.plans.every((p) => !("items" in p))).toBe(true);
  });

  it("detail=items returns each item's evidence source, PR number and merge sha", async () => {
    await sync();
    const r = await status("items");
    expect(r.status).toBe(200);
    const x = r.view.plans.find((p) => p.path === X)!;
    const byId = new Map(x.items!.map((i) => [i.id, i]));
    expect([...byId.keys()].sort()).toEqual(["R1", "R2", "U1", "U2", "U3"]);

    expect(byId.get("U3")).toMatchObject({
      title: "[X-U3] Merged unit",
      state: "done",
      evidence: { source: "merged_pr", prNumber: 40, mergeSha: "40".padEnd(40, "d"), mergedAt: "2026-12-03T00:00:00.000Z" },
    });
    expect(byId.get("U3")!.issueKey).toMatch(/^RSS-\d+$/);
    expect(byId.get("U3")!.issueId).toEqual(expect.any(String));
    expect(byId.get("U1")).toMatchObject({ state: "done", evidence: { source: "checkbox" } });
    expect(byId.get("R1")).toMatchObject({ state: "done", evidence: { source: "checkbox" } });
    expect(byId.get("U2")).toMatchObject({ state: "backlog", evidence: { source: "none" } });
    expect(byId.get("R2")!.evidence).toEqual({ source: "none" });

    const landed = r.view.plans.find((p) => p.path === L)!;
    expect(landed.items![0]).toMatchObject({ id: "U1", state: "done", evidence: { source: "plan_status" } });
  });

  it("an unknown detail value is a 400", async () => {
    const r = await status("everything");
    expect(r.status).toBe(400);
  });

  it("is readable by a read-scope agent key", async () => {
    await sync();
    const r = await status("items", repoId, t, { authorization: `Bearer ${t.agentKeys.read}` });
    expect(r.status).toBe(200);
    expect(r.view.status).toBe("ok");
    expect(r.view.plans).toHaveLength(2);
  });

  it("returns 404 for another workspace's repo id and for ids that are not repos", async () => {
    const other = await seedTenant("rss-b", "RSB");
    const otherRepo = await seedRepo(other);
    await syncRepo({ reads: fake.reads, clock: deps.clock }, { workspaceId: other.ws.id, repoId: otherRepo.id });

    const cross = await status(undefined, otherRepo.id);
    expect(cross.status).toBe(404);
    expect(cross.text).not.toContain(other.sentinel);
    expect(cross.text).not.toContain(REPO);

    expect((await status(undefined, "11111111-1111-4111-8111-111111111111")).status).toBe(404);
    expect((await status(undefined, "not-a-uuid")).status).toBe(404);
    // the owner of the other workspace sees it
    const otherCookie = `tly_session=${await newSession(other, "member")}`;
    expect((await status(undefined, otherRepo.id, other, { cookie: otherCookie })).status).toBe(200);
  });

  it("a removed plan keeps its row and reports removedAt", async () => {
    await sync();
    fake.files.delete(L);
    fake.head = "b".repeat(40);
    expect((await sync()).status).toBe("ok");
    const r = await status("items");
    const landed = r.view.plans.find((p) => p.path === L)!;
    expect(landed.removedAt).toBe(NOW);
    expect(landed.items![0]!.state).toBe("done");
    expect(r.view.plans.find((p) => p.path === X)!.removedAt).toBeNull();
  });

  it("issues the same number of SQL statements for 1 and for 12 plans", async () => {
    await sync();
    const count = async (detail: string) => {
      const spy = vi.spyOn(pool, "query");
      const r = await status(detail);
      const n = spy.mock.calls.length;
      spy.mockRestore();
      expect(r.status).toBe(200);
      return { n, plans: r.view.plans.length };
    };
    const one = { summary: await count("summary"), items: await count("items") };
    for (let i = 0; i < 12; i++) {
      fake.files.set(`docs/plans/2026-12-10-${String(1000 + i)}-feat-p${i}-plan.md`, xPlan(X_UNITS).replace("X plan", `Plan ${i}`).replace("X plan", `Plan ${i}`));
    }
    fake.head = "c".repeat(40);
    expect((await sync()).status).toBe("ok");
    const many = { summary: await count("summary"), items: await count("items") };
    expect(many.summary.plans).toBe(14);
    expect(many.summary.n).toBe(one.summary.n);
    expect(many.items.n).toBe(one.items.n);
    expect(await db.select().from(repoPlanSources).where(eq(repoPlanSources.repoId, repoId))).toHaveLength(14);
  });
});

describe("GET /github/repos sync fields", () => {
  it("adds sync status, shas, pending flag, stale, warning count and owner allowance", async () => {
    await db.update(workspaces).set({ repoSyncAllowedOwners: ["duketopceo"] }).where(eq(workspaces.id, t.ws.id));
    await sync();
    await setRepo({ pendingSha: PENDING_RESYNC });
    const blocked = await seedRepo(t, { fullName: "stranger/other", repoId: 100, syncEnabled: false, syncStatus: "disabled" });

    const r = await call(`${ws()}/github/repos`);
    expect(r.status).toBe(200);
    const repos = r.json.repos as Record<string, unknown>[];
    const kate = repos.find((x) => x.fullName === REPO)!;
    expect(kate).toMatchObject({
      syncEnabled: true,
      syncStatus: "ok",
      lastSyncedSha: "a".repeat(40),
      syncedAt: NOW,
      pendingShaPresent: true,
      stale: true,
      ownerAllowed: true,
    });
    expect(typeof kate.warningCount).toBe("number");
    expect(r.text).not.toContain(PENDING_RESYNC);
    expect("pendingSha" in kate).toBe(false);

    const other = repos.find((x) => x.id === blocked.id)!;
    expect(other).toMatchObject({ syncEnabled: false, syncStatus: "disabled", pendingShaPresent: false, stale: false, ownerAllowed: false, warningCount: 0 });
  });
});
