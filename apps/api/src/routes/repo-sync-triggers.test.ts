import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { app } from "../index.js";
import { db } from "../db/client.js";
import {
  events,
  githubInstallations,
  githubIssueLinks,
  githubRepos,
  issueExternalRefs,
  issueLabels,
  issueSuggestions,
  issues,
  labels,
  projectMilestones,
  projects,
  workflowDefinitions,
  workspaces,
} from "../db/schema.js";
import { REPO_SYNC_ACTOR } from "../lib/actor.js";
import { resetClock, setClock } from "../services/clock.js";
import { transitionIssue } from "../services/issues.js";
import { evaluateIssueCreatedLoops } from "../services/loops.js";
import { settleBackground } from "../services/background.js";
import { PENDING_RESYNC, runRepoSyncTick } from "../services/repo-sync-sweep.js";
import type { RepoSyncDeps } from "../services/repo-sync.js";
import { fakeRepo, type FakeRepo } from "../../test/fake-repo-reads.js";
import { newSession, seedTenant, type Tenant } from "../../test/tenants.js";

const SECRET = "test-webhook-secret";
const REPO = "duketopceo/kate";
const PLAN_PATH = "docs/plans/2026-12-01-1000-feat-x-plan.md";
const NOW = Date.parse("2026-12-05T00:00:00.000Z");
const HEAD = "a".repeat(40);
const NEWER = "b".repeat(40);
const INSTALLATION = 777_001;
const GH_REPO_ID = 555_001;

const PLAN = [
  "---",
  "title: X plan",
  "---",
  "",
  "# X plan",
  "",
  "## Implementation Units",
  "",
  "- [ ] **U1 First unit**",
  "  Goal of U1.",
  "",
  "- [ ] **U2 Second unit**",
  "  Goal of U2.",
  "",
].join("\n");

let t: Tenant;
let fake: FakeRepo;
let deps: RepoSyncDeps;
let repoId: string;
let delivery = 0;

const at = (ms: number): RepoSyncDeps["clock"] => ({ ms: () => ms, now: () => new Date(ms) });

beforeEach(async () => {
  t = await seedTenant("rst", "RST");
  await db.update(workspaces).set({ repoSyncAllowedOwners: ["duketopceo"] }).where(eq(workspaces.id, t.ws.id));
  await db.insert(githubInstallations).values({ workspaceId: t.ws.id, installationId: INSTALLATION + ++delivery, accountLogin: "duketopceo" });
  const [inst] = await db.select().from(githubInstallations).where(eq(githubInstallations.workspaceId, t.ws.id));
  fake = fakeRepo({ [PLAN_PATH]: PLAN });
  deps = { reads: fake.reads, clock: at(NOW) };
  setClock(() => NOW);
  const [row] = await db
    .insert(githubRepos)
    .values({
      workspaceId: t.ws.id,
      installationId: inst!.installationId,
      repoId: GH_REPO_ID + delivery,
      fullName: REPO,
      teamId: t.team.id,
      enabled: true,
      syncEnabled: true,
      syncStatus: "never_synced",
    })
    .returning();
  repoId = row!.id;
});

afterEach(() => resetClock());

const repoRow = async () => (await db.select().from(githubRepos).where(eq(githubRepos.id, repoId)))[0]!;
const setRepo = (set: Partial<typeof githubRepos.$inferInsert>) => db.update(githubRepos).set(set).where(eq(githubRepos.id, repoId));
const tick = (opts: { reconcile?: boolean; ms?: number } = {}) =>
  runRepoSyncTick(opts.ms ? { reads: fake.reads, clock: at(opts.ms) } : deps, new Date(opts.ms ?? NOW), {
    reconcile: opts.reconcile ?? false,
    workspaceId: t.ws.id,
  });
const tenantIssues = () => db.select().from(issues).where(eq(issues.workspaceId, t.ws.id));
const byPrefix = async (p: string) => (await tenantIssues()).find((i) => i.title.startsWith(p))!;

async function hook(event: string, payload: Record<string, unknown>, signature?: string) {
  const full = {
    installation: { id: (await db.select().from(githubInstallations).where(eq(githubInstallations.workspaceId, t.ws.id)))[0]!.installationId },
    repository: { id: (await repoRow()).repoId, full_name: REPO, default_branch: "main" },
    ...payload,
  };
  const body = JSON.stringify(full);
  const sig = signature ?? `sha256=${createHmac("sha256", SECRET).update(body, "utf8").digest("hex")}`;
  const res = await app.fetch(
    new Request("http://api.test/webhooks/github", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": sig, "x-github-event": event, "x-github-delivery": `rst-${++delivery}-${Math.random()}` },
      body,
    }),
  );
  return res.status;
}

const push = (ref: string, sha: string, sig?: string) => hook("push", { ref, after: sha, head_commit: { id: sha } }, sig);

interface Resp {
  error: { code: string; message: string };
  diffHash: string;
  [key: string]: unknown;
}

type Cred = "owner_pat" | "member" | "agent_write" | "owner_session";
async function call(path: string, body: unknown, cred: Cred = "owner_pat", tenant: Tenant = t, method = "POST") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cred === "owner_pat") headers.authorization = `Bearer ${tenant.pats.write}`;
  else if (cred === "agent_write") headers.authorization = `Bearer ${tenant.agentKeys.write}`;
  else headers.cookie = `tly_session=${await newSession(tenant, cred === "member" ? "member" : "owner")}`;
  const res = await app.fetch(new Request(`http://api.test/v1/workspaces/${tenant.ws.slug}${path}`, { method, headers, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Resp };
}

describe("webhook triggers", () => {
  it("a signed push to the default branch marks the repo pending and does nothing else", async () => {
    expect(await push("refs/heads/main", HEAD)).toBe(200);
    const row = await repoRow();
    expect(row.pendingSha).toBe(HEAD);
    expect(row.syncStatus).toBe("never_synced");
    expect(row.lastSyncedSha).toBeNull();
    expect(fake.calls.tree).toBe(0);
    expect(await tenantIssues()).toHaveLength(0);
  });

  it("a push to another branch, or to a repo with sync off, changes nothing", async () => {
    expect(await push("refs/heads/feature", HEAD)).toBe(200);
    expect((await repoRow()).pendingSha).toBeNull();
    await setRepo({ syncEnabled: false });
    expect(await push("refs/heads/main", HEAD)).toBe(200);
    expect((await repoRow()).pendingSha).toBeNull();
  });

  it("a bad signature is 401 and changes nothing", async () => {
    expect(await push("refs/heads/main", HEAD, "sha256=" + "0".repeat(64))).toBe(401);
    expect((await repoRow()).pendingSha).toBeNull();
  });

  it("a PR merged into the default branch marks pending with the merge sha; other bases do not", async () => {
    const pr = (base: string, merged: boolean) => ({
      action: "closed",
      pull_request: { number: 9, merged, title: "feat: x (U1)", html_url: "https://github.com/x/y/pull/9", merge_commit_sha: NEWER, head: { ref: "topic" }, base: { ref: base } },
    });
    expect(await hook("pull_request", pr("develop", true))).toBe(200);
    expect(await hook("pull_request", pr("main", false))).toBe(200);
    expect((await repoRow()).pendingSha).toBeNull();
    expect(await hook("pull_request", pr("main", true))).toBe(200);
    expect((await repoRow()).pendingSha).toBe(NEWER);
  });
});

describe("sweep", () => {
  it("AE4: a lost webhook is caught by the reconcile check and the head is synced", async () => {
    fake.head = HEAD;
    await setRepo({ lastSyncedSha: "c".repeat(40), syncStatus: "ok" });
    expect(await tick({ reconcile: false })).toMatchObject({ synced: 0 });
    expect(fake.calls.tree).toBe(0);

    const result = await tick({ reconcile: true });
    expect(result.synced).toBe(1);
    const row = await repoRow();
    expect(row.lastSyncedSha).toBe(HEAD);
    expect(row.syncStatus).toBe("ok");
    expect(row.pendingSha).toBeNull();
    expect((await tenantIssues()).length).toBe(2);
  });

  it("reconcile leaves an up-to-date repo alone", async () => {
    fake.head = HEAD;
    await setRepo({ lastSyncedSha: HEAD, syncStatus: "ok" });
    expect((await tick({ reconcile: true })).synced).toBe(0);
    expect(fake.calls.tree).toBe(0);
  });

  it("a pending push is synced at exactly that commit and cleared", async () => {
    fake.head = NEWER;
    await push("refs/heads/main", HEAD);
    expect((await tick()).synced).toBe(1);
    const row = await repoRow();
    expect(row.lastSyncedSha).toBe(HEAD);
    expect(row.pendingSha).toBeNull();
  });

  it("a newer push during a sync keeps its pending sha", async () => {
    await push("refs/heads/main", HEAD);
    const inner = fake.reads.getPlanTree;
    const reads = {
      ...fake.reads,
      getPlanTree: async (...a: Parameters<typeof inner>) => {
        await setRepo({ pendingSha: NEWER });
        return inner(...a);
      },
    };
    await runRepoSyncTick({ reads, clock: at(NOW) }, new Date(NOW), { reconcile: false, workspaceId: t.ws.id });
    const row = await repoRow();
    expect(row.lastSyncedSha).toBe(HEAD);
    expect(row.pendingSha).toBe(NEWER);
  });

  it("an unreadable pinned commit is dropped and the next tick syncs the default branch head", async () => {
    const pinned = "c".repeat(40);
    await push("refs/heads/main", pinned);
    const reads = {
      ...fake.reads,
      getPlanTree: async (...a: Parameters<typeof fake.reads.getPlanTree>) =>
        a[2] === pinned ? ({ ok: false, reason: "not_found" } as const) : fake.reads.getPlanTree(...a),
    };
    await runRepoSyncTick({ reads, clock: at(NOW) }, new Date(NOW), { reconcile: false, workspaceId: t.ws.id });
    const failed = await repoRow();
    expect(failed).toMatchObject({ syncStatus: "failed", syncErrorCode: "not_found", pendingSha: null, lastSyncedSha: null });

    const later = NOW + 3 * 60 * 60_000;
    const res = await runRepoSyncTick({ reads, clock: at(later) }, new Date(later), { reconcile: false, workspaceId: t.ws.id });
    expect(res.synced).toBe(1);
    expect((await repoRow()).lastSyncedSha).toBe(HEAD);
  });

  it("a sync disabled while its run is in flight stays disabled and writes nothing", async () => {
    await push("refs/heads/main", HEAD);
    const reads = {
      ...fake.reads,
      getBlob: async (...a: Parameters<typeof fake.reads.getBlob>) => {
        expect((await call("/github/repos/sync", { fullName: REPO, enabled: false })).status).toBe(200);
        return fake.reads.getBlob(...a);
      },
    };
    const res = await runRepoSyncTick({ reads, clock: at(NOW) }, new Date(NOW), { reconcile: false, workspaceId: t.ws.id });
    expect(res.synced).toBe(0);
    expect(await repoRow()).toMatchObject({ syncEnabled: false, syncStatus: "disabled", lastSyncedSha: null, nextSyncAt: null });
    expect(await tenantIssues()).toHaveLength(0);
  });

  it("re-enabling reconciles a mirrored issue edited while sync was off", async () => {
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    expect((await call("/github/repos/sync", { fullName: REPO, enabled: true })).status).toBe(200);
    expect((await tick()).synced).toBe(1);
    const u1 = await byPrefix("[X-U1]");

    expect((await call("/github/repos/sync", { fullName: REPO, enabled: false })).status).toBe(200);
    await db.update(issues).set({ title: "edited while off" }).where(eq(issues.id, u1.id));
    expect((await call("/github/repos/sync", { fullName: REPO, enabled: true })).status).toBe(200);
    expect((await tick()).synced).toBe(1);
    expect((await tenantIssues()).find((i) => i.id === u1.id)!.title).toBe("[X-U1] First unit");
  });

  it("two overlapping ticks claim the repo once", async () => {
    await push("refs/heads/main", HEAD);
    const [a, b] = await Promise.all([tick(), tick()]);
    expect(a.synced + b.synced).toBe(1);
    expect(fake.calls.tree).toBe(1);
  });

  it("skips a repo whose owner is not allowed, or with sync or the connection off", async () => {
    await setRepo({ pendingSha: HEAD });
    await db.update(workspaces).set({ repoSyncAllowedOwners: [] }).where(eq(workspaces.id, t.ws.id));
    expect((await tick()).synced).toBe(0);
    await db.update(workspaces).set({ repoSyncAllowedOwners: ["DukeTopCEO"] }).where(eq(workspaces.id, t.ws.id));
    await setRepo({ syncEnabled: false });
    expect((await tick()).synced).toBe(0);
    await setRepo({ syncEnabled: true, enabled: false });
    expect((await tick()).synced).toBe(0);
    expect(fake.calls.tree).toBe(0);
    await setRepo({ enabled: true });
    expect((await tick()).synced).toBe(1);
  });

  it("a disconnected repo keeps sync_enabled, is skipped, and resumes after reconnect", async () => {
    const off = await call("/github/repos/disconnect", { fullName: REPO });
    expect(off.status).toBe(200);
    expect(off.body).toMatchObject({ fullName: REPO, enabled: false, pendingShaPresent: false, ownerAllowed: true, warningCount: 0 });
    expect(off.body).not.toHaveProperty("pendingSha");
    expect((await repoRow()).syncEnabled).toBe(true);
    await setRepo({ pendingSha: HEAD });
    expect((await tick()).synced).toBe(0);
    const on = await call("/github/repos/connect", { fullName: REPO });
    expect(on.status).toBe(200);
    expect(on.body).toMatchObject({ fullName: REPO, enabled: true, pendingShaPresent: true, ownerAllowed: true });
    expect(on.body).not.toHaveProperty("pendingSha");
    expect((await repoRow()).syncEnabled).toBe(true);
    expect((await tick()).synced).toBe(1);
  });

  it("a failed sync counts the attempt, backs off, and stores no token text", async () => {
    await setRepo({ pendingSha: HEAD });
    const reads = {
      ...fake.reads,
      getDefaultBranchHead: async (): Promise<never> => {
        throw new Error("request failed with token ghs_SECRETTOKEN123");
      },
    };
    await runRepoSyncTick({ reads, clock: at(NOW) }, new Date(NOW), { reconcile: false, workspaceId: t.ws.id });
    let row = await repoRow();
    expect(row.syncStatus).toBe("failed");
    expect(row.syncAttempts).toBe(1);
    expect(row.nextSyncAt!.getTime()).toBeGreaterThan(NOW);
    expect(row.pendingSha).toBe(HEAD);
    expect(JSON.stringify(row)).not.toContain("ghs_SECRETTOKEN123");

    expect((await tick()).synced).toBe(0); // still inside the backoff window
    expect(fake.calls.tree).toBe(0);
    const later = row.nextSyncAt!.getTime() + 1000;
    expect((await tick({ ms: later })).synced).toBe(1);
    row = await repoRow();
    expect(row.syncAttempts).toBe(0);
    expect(row.syncStatus).toBe("ok");
  });

  it("a tick failure at 40 prior attempts caps the backoff instead of overflowing", async () => {
    await setRepo({ pendingSha: HEAD, syncAttempts: 40 });
    const reads = {
      ...fake.reads,
      getDefaultBranchHead: async (): Promise<never> => {
        throw new Error("boom");
      },
    };
    const res = await runRepoSyncTick({ reads, clock: at(NOW) }, new Date(NOW), { reconcile: false, workspaceId: t.ws.id });
    expect(res.failed).toBe(1);
    const row = await repoRow();
    expect(row.syncAttempts).toBe(41);
    expect(row.nextSyncAt!.getTime()).toBe(NOW + 60 * 60_000);
  });

  it("a read failure from GitHub backs off the same way", async () => {
    await setRepo({ pendingSha: HEAD });
    fake.failWith = { ok: false, reason: "error", status: 502 };
    await tick();
    fake.failWith = null;
    const row = await repoRow();
    expect(row.syncAttempts).toBe(1);
    expect(row.syncErrorCode).toBe("github_502");
    expect(row.nextSyncAt!.getTime()).toBeGreaterThan(NOW);
  });
});

describe("POST /github/repos/sync", () => {
  it("a member gets 403, nothing changes", async () => {
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    const r = await call("/github/repos/sync", { fullName: REPO, enabled: true }, "member");
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe("FORBIDDEN_ROLE");
    expect((await repoRow()).syncEnabled).toBe(false);
  });

  it("an admin PAT enables (never_synced, queued) and disables (disabled)", async () => {
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    const on = await call("/github/repos/sync", { fullName: REPO, enabled: true });
    expect(on.status).toBe(200);
    expect(on.body.applied).toBe(true);
    let row = await repoRow();
    expect(row).toMatchObject({ syncEnabled: true, syncStatus: "never_synced", pendingSha: PENDING_RESYNC });
    expect((await tick()).synced).toBe(1);
    expect((await repoRow()).pendingSha).toBeNull();

    const off = await call("/github/repos/sync", { fullName: REPO, enabled: false });
    expect(off.status).toBe(200);
    row = await repoRow();
    expect(row).toMatchObject({ syncEnabled: false, syncStatus: "disabled", pendingSha: null });
  });

  it("an agent key cannot apply but gets a dry-run preview that changes nothing", async () => {
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    const apply = await call("/github/repos/sync", { fullName: REPO, enabled: true, mode: "apply" }, "agent_write");
    expect(apply.status).toBe(403);
    const dry = await call("/github/repos/sync", { fullName: REPO, enabled: true, mode: "dry_run" }, "agent_write");
    expect(dry.status).toBe(200);
    expect(dry.body).toMatchObject({
      applied: false,
      fullName: REPO,
      ownerAllowed: true,
      current: { syncEnabled: false, syncStatus: "disabled", connected: true },
      next: { syncEnabled: true },
    });
    expect((await repoRow()).syncEnabled).toBe(false);
  });

  it("refuses an owner outside the allowed list with 403 OWNER_NOT_ALLOWED, in apply and preview", async () => {
    await db.insert(githubRepos).values({ workspaceId: t.ws.id, fullName: "Bartlett-Roofs/yam", enabled: true });
    const r = await call("/github/repos/sync", { fullName: "Bartlett-Roofs/yam", enabled: true });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe("OWNER_NOT_ALLOWED");
    const dry = await call("/github/repos/sync", { fullName: "Bartlett-Roofs/yam", enabled: true, mode: "dry_run" });
    expect(dry.status).toBe(200);
    expect(dry.body.ownerAllowed).toBe(false);
    const [row] = await db.select().from(githubRepos).where(eq(githubRepos.fullName, "Bartlett-Roofs/yam"));
    expect(row!.syncEnabled).toBe(false);
  });

  it("disabling is allowed even when the owner has since left the allowed list", async () => {
    await db.update(workspaces).set({ repoSyncAllowedOwners: [] }).where(eq(workspaces.id, t.ws.id));
    const r = await call("/github/repos/sync", { fullName: REPO, enabled: false });
    expect(r.status).toBe(200);
    expect((await repoRow()).syncEnabled).toBe(false);
  });

  it("an unlinked repo, or another workspace's repo, is 404", async () => {
    expect((await call("/github/repos/sync", { fullName: "duketopceo/none", enabled: true })).status).toBe(404);
    const other = await seedTenant("rst-other", "RSO");
    await db.update(workspaces).set({ repoSyncAllowedOwners: ["duketopceo"] }).where(eq(workspaces.id, other.ws.id));
    const r = await call("/github/repos/sync", { fullName: REPO, enabled: false }, "owner_pat", other);
    expect(r.status).toBe(404);
    expect((await repoRow()).syncEnabled).toBe(true);
  });
});

describe("POST /github/repos/resync", () => {
  it("marks the repo for the next tick; the tick syncs the head and clears the marker", async () => {
    fake.head = HEAD;
    await setRepo({ lastSyncedSha: HEAD, syncStatus: "ok" });
    const r = await call("/github/repos/resync", { fullName: REPO });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ fullName: REPO, queued: true, coalesced: null });
    const row = await repoRow();
    expect(row.pendingSha).toBe(PENDING_RESYNC);
    expect(row.lastResyncAt!.getTime()).toBe(NOW);
    expect((await tick()).synced).toBe(1);
    expect((await repoRow()).pendingSha).toBeNull();
    expect((await tenantIssues()).length).toBe(2);
  });

  it("two resyncs while one is in flight return the same run and mark nothing", async () => {
    await setRepo({ syncStatus: "syncing", nextSyncAt: new Date(NOW + 600_000), lastResyncAt: new Date(NOW - 3_600_000) });
    const a = await call("/github/repos/resync", { fullName: REPO });
    const b = await call("/github/repos/resync", { fullName: REPO });
    for (const r of [a, b]) {
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ status: "syncing", queued: false, coalesced: "in_flight" });
    }
    const row = await repoRow();
    expect(row.pendingSha).toBeNull();
    expect(row.lastResyncAt!.getTime()).toBe(NOW - 3_600_000);
  });

  it("a resync within 60 seconds of the last one returns the last run without marking", async () => {
    await setRepo({ syncStatus: "ok", lastSyncedSha: HEAD, lastResyncAt: new Date(NOW - 30_000) });
    const r = await call("/github/repos/resync", { fullName: REPO });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "ok", lastSyncedSha: HEAD, queued: false, coalesced: "recent" });
    const row = await repoRow();
    expect(row.pendingSha).toBeNull();
    expect(row.lastResyncAt!.getTime()).toBe(NOW - 30_000);
    expect(fake.calls.tree).toBe(0);
  });

  it("a stale in-flight lease does not block a resync", async () => {
    await setRepo({ syncStatus: "syncing", nextSyncAt: new Date(NOW - 1000) });
    const r = await call("/github/repos/resync", { fullName: REPO });
    expect(r.body.queued).toBe(true);
  });

  it("is 404 for an unlinked repo or another workspace's repo, and works for an agent key", async () => {
    expect((await call("/github/repos/resync", { fullName: "duketopceo/none" })).status).toBe(404);
    const other = await seedTenant("rst-o2", "RO2");
    expect((await call("/github/repos/resync", { fullName: REPO }, "owner_pat", other)).status).toBe(404);
    expect((await repoRow()).pendingSha).toBeNull();
    expect((await call("/github/repos/resync", { fullName: REPO }, "agent_write")).status).toBe(200);
  });

  it("refuses a repo whose sync is off", async () => {
    await setRepo({ syncEnabled: false });
    const r = await call("/github/repos/resync", { fullName: REPO });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("SYNC_DISABLED");
  });
});

describe("REPO_OWNED guard", () => {
  let key: string;
  let issueId: string;

  beforeEach(async () => {
    await setRepo({ pendingSha: HEAD });
    expect((await tick()).synced).toBe(1);
    const u1 = await byPrefix("[X-U1]");
    key = u1.key;
    issueId = u1.id;
  });

  const patch = (body: unknown, cred: Cred = "agent_write") => call(`/issues/${key}`, body, cred, t, "PATCH");
  const expectOwned = (r: { status: number; body: Resp }) => {
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("REPO_OWNED");
    expect(r.body.error.message).toContain(PLAN_PATH);
  };
  const row = async () => (await db.select().from(issues).where(eq(issues.id, issueId)))[0]!;

  it("AE3: an agent update_issue to done is refused with REPO_OWNED naming the plan file", async () => {
    const before = await row();
    expectOwned(await patch({ state: "done" }));
    expect((await row()).state).toBe(before.state);
  });

  it("refuses title, description and milestone edits, for agents and humans", async () => {
    const before = await row();
    const [other] = await db
      .insert(projectMilestones)
      .values({ workspaceId: t.ws.id, projectId: before.projectId!, title: "Elsewhere" })
      .returning();
    expectOwned(await patch({ title: "renamed" }));
    expectOwned(await patch({ description: "rewritten" }, "owner_session"));
    expectOwned(await patch({ milestoneId: other!.id }));
    expectOwned(await patch({ milestoneId: null }, "owner_pat"));
    const after = await row();
    expect(after).toMatchObject({ title: before.title, description: before.description, milestoneId: before.milestoneId });
  });

  it("refuses a project move that would drop the milestone, and a mixed patch changes nothing", async () => {
    const before = await row();
    const [p] = await db.insert(projects).values({ workspaceId: t.ws.id, name: "Elsewhere" }).returning();
    expectOwned(await patch({ projectId: p!.id }));
    expectOwned(await patch({ priority: "high", title: "mixed" }));
    const after = await row();
    expect(after.projectId).toBe(before.projectId);
    expect(after.priority).toBe(before.priority);
  });

  it("keeps labels, assignee and priority editable", async () => {
    const [label] = await db.insert(labels).values({ workspaceId: t.ws.id, name: "triaged", color: "#000000" }).returning();
    const r = await patch({ labelIds: [label!.id], priority: "high", assigneeType: "agent", assigneeId: t.agent.id });
    expect(r.status).toBe(200);
    expect((await db.select().from(issueLabels).where(eq(issueLabels.issueId, issueId))).length).toBeGreaterThanOrEqual(1);
    expect((await row()).priority).toBe("high");
  });

  it("refuses transitions through the service for any caller except the sync actor", async () => {
    await expect(transitionIssue(t.ws.id, key, "todo", { type: "human", id: t.people.owner.id })).rejects.toMatchObject({ code: "REPO_OWNED" });
    await expect(transitionIssue(t.ws.id, key, "todo", { type: "system", id: null })).rejects.toMatchObject({ code: "REPO_OWNED" });
    await expect(transitionIssue(t.ws.id, key, "todo", { ...REPO_SYNC_ACTOR })).rejects.toMatchObject({ code: "REPO_OWNED" });
    const moved = await transitionIssue(t.ws.id, key, "todo", REPO_SYNC_ACTOR);
    expect(moved.state).toBe("todo");
  });

  it("refuses marking a repo-owned issue a duplicate through the relations route", async () => {
    const other = await byPrefix("[X-U2]");
    const r = await call(`/issues/${key}/relations`, { targetIssueId: other.id, relationType: "duplicate" }, "owner_pat");
    expectOwned(r);
    expect((await row()).state).not.toBe("duplicate");
  });

  it("bulk update cannot reach the guarded fields and leaves them alone", async () => {
    const before = await row();
    const [label] = await db.insert(labels).values({ workspaceId: t.ws.id, name: "bulk", color: "#000000" }).returning();
    const r = await call("/issues/bulk", { ids: [issueId], addLabelIds: [label!.id], state: "done", title: "x" }, "owner_pat");
    expect(r.status).toBe(200);
    const after = await row();
    expect(after).toMatchObject({ state: before.state, title: before.title, description: before.description });
  });

  it("accepting a duplicate suggestion on a repo-owned issue is refused with REPO_OWNED", async () => {
    const other = await byPrefix("[X-U2]");
    const [sug] = await db
      .insert(issueSuggestions)
      .values({ workspaceId: t.ws.id, issueId, kind: "duplicate", suggestedValue: other.id, reason: "looks alike" })
      .returning();
    const r = await call(`/issues/${key}/suggestions/${sug!.id}`, { state: "accepted" }, "owner_pat", t, "PATCH");
    expectOwned(r);
    const [after] = await db.select().from(issueSuggestions).where(eq(issueSuggestions.id, sug!.id));
    expect(after!.state).toBe("pending");
    expect((await row()).state).not.toBe("duplicate");
    const dismissed = await call(`/issues/${key}/suggestions/${sug!.id}`, { state: "dismissed" }, "owner_pat", t, "PATCH");
    expect(dismissed.status).toBe(200);
  });

  it("a workflow set_field skips title and description of a repo-owned issue but applies other fields", async () => {
    await db.insert(workflowDefinitions).values({
      workspaceId: t.ws.id,
      name: "retitle",
      trigger: "issue.created",
      condition: {},
      action: { type: "set_field", fields: { title: "workflow title", description: "workflow body", priority: "urgent" } },
    });
    const before = await row();
    const plain = (
      await db
        .insert(issues)
        .values({ workspaceId: t.ws.id, teamId: t.team.id, key: "RST-9201", number: 9201, title: "plain wf", state: "backlog" })
        .returning()
    )[0]!;
    expect(await evaluateIssueCreatedLoops({ workspaceId: t.ws.id, issue: before })).toBe(1);
    expect(await evaluateIssueCreatedLoops({ workspaceId: t.ws.id, issue: plain })).toBe(1);
    expect(await row()).toMatchObject({ title: before.title, description: before.description, priority: "urgent" });
    const [plainAfter] = await db.select().from(issues).where(eq(issues.id, plain.id));
    expect(plainAfter).toMatchObject({ title: "workflow title", description: "workflow body" });
  });

  it("an inbound GitHub issues.edited does not overwrite a repo-owned issue", async () => {
    const before = await row();
    const [link] = await db
      .insert(githubIssueLinks)
      .values({ workspaceId: t.ws.id, repoId, ghIssueId: 880_011, ghIssueNumber: 11, issueId, ghState: "open" })
      .returning();
    const status = await hook("issues", {
      action: "edited",
      issue: { id: link!.ghIssueId, number: 11, title: "hijacked title", body: "hijacked body", html_url: `https://github.com/${REPO}/issues/11` },
      changes: { title: { from: before.title }, body: { from: before.description } },
      sender: { login: "octocat" },
    });
    expect(status).toBe(200);
    await settleBackground();
    const after = await row();
    expect(after.title).toBe(before.title);
    expect(after.description).toBe(before.description);
    const edited = await db.select().from(events).where(and(eq(events.entityId, issueId), eq(events.action, "edited")));
    expect(edited).toHaveLength(0);
  });

  it("a merged PR on the issue's branch leaves a repo-owned issue's state unchanged without error", async () => {
    const before = await row();
    const status = await hook("pull_request", {
      action: "closed",
      pull_request: {
        number: 77,
        merged: true,
        title: "feat: first unit",
        html_url: `https://github.com/${REPO}/pull/77`,
        merge_commit_sha: NEWER,
        head: { ref: `${key}-first-unit` },
        base: { ref: "develop" },
      },
    });
    expect(status).toBe(200);
    await settleBackground();
    const after = await row();
    expect(after.state).toBe(before.state);
    const moved = await db.select().from(events).where(and(eq(events.entityId, issueId), eq(events.action, "state_changed")));
    expect(moved).toHaveLength(0);
  });

  it("bulk update refuses a project move of a repo-owned issue and changes nothing", async () => {
    const before = await row();
    const plain = (
      await db
        .insert(issues)
        .values({ workspaceId: t.ws.id, teamId: t.team.id, key: "RST-9101", number: 9101, title: "plain bulk", state: "backlog" })
        .returning()
    )[0]!;
    const [p] = await db.insert(projects).values({ workspaceId: t.ws.id, name: "Bulk target" }).returning();
    const r = await call("/issues/bulk", { ids: [issueId, plain.id], projectId: p!.id }, "owner_pat");
    expectOwned(r);
    expect((await row()).projectId).toBe(before.projectId);
    const [plainAfter] = await db.select().from(issues).where(eq(issues.id, plain.id));
    expect(plainAfter!.projectId).toBeNull();
    const ok = await call("/issues/bulk", { ids: [plain.id], projectId: p!.id }, "owner_pat");
    expect(ok.status).toBe(200);
  });

  it("a PATCH echoing the unchanged title, description and state succeeds; changing one is refused", async () => {
    const before = await row();
    const echo = await patch({ title: before.title, description: before.description, state: before.state, priority: "high" });
    expect(echo.status).toBe(200);
    expect((await row()).priority).toBe("high");
    expectOwned(await patch({ title: before.title, description: "changed" }));
    expectOwned(await patch({ title: before.title, state: "todo" }));
    expectOwned(await patch({ milestoneId: null, title: "x" }));
    expect(await row()).toMatchObject({ title: before.title, description: before.description, state: before.state });
  });

  it("manual import_plan cannot overwrite a repo-owned issue", async () => {
    const [project] = await db.select().from(projects).where(eq(projects.id, (await row()).projectId!));
    const markdown = ["# X plan", "", "## Implementation Units", "", "### U1. A manual rename", "", "**Goal:** Different.", ""].join("\n");
    const body = (extra: Record<string, unknown> = {}) => ({
      project: project!.id,
      teamKey: t.team.key,
      plan: { scope: "X", source: { repo: REPO, path: PLAN_PATH, sha: "abc1234" }, markdown },
      ...extra,
    });
    const dry = await call("/import/plan", body());
    expect(dry.status).toBe(200);
    const applied = await call("/import/plan", body({ mode: "apply", diffHash: dry.body.diffHash }));
    expectOwned(applied);
    const after = await row();
    expect(after.title).toBe("[X-U1] First unit");
    const [ref] = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, issueId), eq(issueExternalRefs.system, "plan")));
    expect((ref!.meta as { via?: string }).via).toBe("repo_sync");
  });

  it("the sync itself still updates repo-owned fields when the file changes", async () => {
    fake.files.set(PLAN_PATH, PLAN.replace("First unit", "First unit renamed"));
    fake.head = NEWER;
    await setRepo({ pendingSha: NEWER });
    expect((await tick()).synced).toBe(1);
    expect((await row()).title).toBe("[X-U1] First unit renamed");
  });

  it("disabling sync releases the lock, and re-enabling restores it", async () => {
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    const free = await patch({ title: "edited while sync is off", state: "todo" });
    expect(free.status).toBe(200);
    expect((await row()).title).toBe("edited while sync is off");
    await setRepo({ syncEnabled: true });
    expectOwned(await patch({ title: "edited again" }));
    expect((await row()).title).toBe("edited while sync is off");
  });

  it("a disconnected repo (enabled false) also releases the lock", async () => {
    await setRepo({ enabled: false });
    expect((await patch({ title: "free" })).status).toBe(200);
  });

  it("a repo with the same name in another workspace does not own this workspace's issue", async () => {
    const other = await seedTenant("rst2", "RS2");
    await db.insert(githubRepos).values({
      workspaceId: other.ws.id,
      installationId: INSTALLATION + 900,
      repoId: GH_REPO_ID + 900,
      fullName: REPO,
      teamId: other.team.id,
      enabled: true,
      syncEnabled: true,
      syncStatus: "never_synced",
    });
    await setRepo({ syncEnabled: false, syncStatus: "disabled" });
    expect((await patch({ title: "still free" })).status).toBe(200);
  });

  it("an issue without a sync-owned plan ref stays fully editable", async () => {
    const [plain] = await db
      .insert(issues)
      .values({ workspaceId: t.ws.id, teamId: t.team.id, key: "RST-9001", number: 9001, title: "plain", state: "backlog" })
      .returning();
    const r = await call(`/issues/${plain!.key}`, { title: "plain renamed", state: "todo" }, "agent_write", t, "PATCH");
    expect(r.status).toBe(200);
  });
});
