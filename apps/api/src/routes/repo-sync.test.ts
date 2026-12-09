import { and, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/client.js";
import {
  events,
  githubRepos,
  issueExternalRefs,
  issues,
  planImports,
  projectMilestones,
  projects,
  repoPlanSources,
} from "../db/schema.js";
import { resetClock, setClock } from "../services/clock.js";
import { syncRepo, type RepoSyncDeps } from "../services/repo-sync.js";
import { seedTenant, type Tenant } from "../../test/tenants.js";
import { fakeRepo, mergedPr, type FakeRepo } from "../../test/fake-repo-reads.js";

const REPO = "duketopceo/kate";
const X = "docs/plans/2026-12-01-1000-feat-x-plan.md";
const Y = "docs/plans/2026-12-02-1000-feat-y-plan.md";

interface PlanSpec {
  title: string;
  status?: string;
  scope?: string;
  units?: [id: string, title: string, checked?: boolean][];
  reqs?: [id: string, text: string, checked?: boolean][];
  phase?: string;
}

function plan(spec: PlanSpec): string {
  const fm = [
    "---",
    `title: ${spec.title}`,
    ...(spec.status ? [`status: ${spec.status}`] : []),
    ...(spec.scope ? [`scope: ${spec.scope}`] : []),
    "---",
    "",
    `# ${spec.title}`,
    "",
    "## Requirements",
    "",
    ...(spec.reqs ?? []).map(([id, text, c]) => `- ${c ? "[x] " : ""}${id}. ${text}`),
    "",
    "## Implementation Units",
    "",
    ...(spec.phase ? [`### ${spec.phase}`, ""] : []),
    ...(spec.units ?? []).flatMap(([id, title, c]) => [
      `- ${c ? "[x]" : "[ ]"} **${id} ${title}**`,
      `  Goal of ${id}.`,
      "",
    ]),
  ];
  return fm.join("\n");
}

const XPLAN: PlanSpec = {
  title: "X plan",
  units: [
    ["U1", "First unit"],
    ["U2", "Second unit"],
    ["U3", "Third unit"],
  ],
  reqs: [
    ["R1", "Must do one"],
    ["R2", "Must do two"],
  ],
};
const YPLAN: PlanSpec = { title: "Y plan", units: [["U1", "Y first"], ["U2", "Y second"]] };

let t: Tenant;
let fake: FakeRepo;
let repoId: string;
let deps: RepoSyncDeps;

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
  t = await seedTenant("rs", "RSY");
  fake = fakeRepo({ [X]: plan(XPLAN), [Y]: plan(YPLAN) });
  const row = await seedRepo(t);
  repoId = row.id;
  setClock(() => Date.parse("2026-12-05T00:00:00.000Z"));
  deps = { reads: fake.reads, clock: { ms: () => Date.parse("2026-12-05T00:00:00.000Z"), now: () => new Date("2026-12-05T00:00:00.000Z") } };
});

afterEach(() => resetClock());

const sync = (sha?: string) => syncRepo(deps, { workspaceId: t.ws.id, repoId, ...(sha ? { sha } : {}) });
const allIssues = () => db.select().from(issues).where(eq(issues.workspaceId, t.ws.id));
const byTitle = async (prefix: string) => (await allIssues()).find((i) => i.title.startsWith(prefix))!;
const repoRow = async () => (await db.select().from(githubRepos).where(eq(githubRepos.id, repoId)))[0]!;
const sources = () => db.select().from(repoPlanSources).where(eq(repoPlanSources.repoId, repoId));
const imports = () => db.select().from(planImports).where(eq(planImports.workspaceId, t.ws.id));
const evs = () => db.select().from(events).where(eq(events.workspaceId, t.ws.id));

describe("syncRepo", () => {
  it("AE1: PR evidence marks a unit done, and a revert merge moves it back", async () => {
    fake.prs = [
      mergedPr({ number: 40, title: "feat: thing (U3)", body: `touches ${X}`, mergedAt: "2026-12-03T00:00:00.000Z", mergeCommitSha: "40".padEnd(40, "d") }),
    ];
    fake.prFiles.set(40, [X]);

    const first = await sync();
    expect(first.status).toBe("ok");

    const [project] = await db.select().from(projects).where(eq(projects.workspaceId, t.ws.id));
    expect(project?.name).toBe("kate");
    expect((await repoRow()).projectId).toBe(project!.id);

    const milestones = await db.select().from(projectMilestones).where(eq(projectMilestones.projectId, project!.id));
    expect(milestones.map((m) => m.title).sort()).toEqual(["X plan", "Y plan"]);

    const rows = await allIssues();
    expect(rows).toHaveLength(3 + 2 + 2 + 0); // x units + x reqs + y units (2) + y reqs (0) = 7
    const u3 = await byTitle("[X-U3]");
    expect(u3.state).toBe("done");
    expect((await byTitle("[X-U1]")).state).toBe("backlog");
    const prRefs = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, u3.id), eq(issueExternalRefs.system, "github_pr")));
    expect(prRefs).toHaveLength(1);
    expect(prRefs[0]!.externalId).toBe(`${REPO}#40:${u3.key}`);
    expect((prRefs[0]!.meta as { mergeSha: string }).mergeSha).toBe("40".padEnd(40, "d"));

    fake.prs = [
      ...fake.prs,
      mergedPr({ number: 41, title: "Revert thing", body: `This reverts commit ${"40".padEnd(40, "d")}.`, mergedAt: "2026-12-05T12:00:00.000Z" }),
    ];
    fake.head = "b".repeat(40);
    deps = { ...deps, clock: { ms: () => Date.parse("2026-12-06T00:00:00.000Z"), now: () => new Date("2026-12-06T00:00:00.000Z") } };
    const second = await sync();
    expect(second.status).toBe("ok");
    expect((await byTitle("[X-U3]")).state).toBe("backlog");
    const left = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, u3.id), eq(issueExternalRefs.system, "github_pr")));
    expect(left).toHaveLength(0);
  });

  it("a GitHub UI revert (Reverts owner/repo#N) clears stored evidence and is not evidence itself", async () => {
    fake.prs = [
      mergedPr({ number: 40, title: "feat: thing (U3)", body: `touches ${X}`, mergedAt: "2026-12-03T00:00:00.000Z" }),
    ];
    fake.prFiles.set(40, [X]);
    await sync();
    expect((await byTitle("[X-U3]")).state).toBe("done");
    fake.prs = [
      ...fake.prs,
      mergedPr({ number: 41, title: 'Revert "feat: thing (U3)"', body: `Reverts ${REPO}#40`, mergedAt: "2026-12-05T12:00:00.000Z" }),
    ];
    fake.head = "b".repeat(40);
    deps = { ...deps, clock: { ms: () => Date.parse("2026-12-06T00:00:00.000Z"), now: () => new Date("2026-12-06T00:00:00.000Z") } };
    const res = await sync();
    expect(res.status).toBe("ok");
    const u3 = await byTitle("[X-U3]");
    expect(u3.state).toBe("backlog");
    const prRefs = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, u3.id), eq(issueExternalRefs.system, "github_pr")));
    expect(prRefs).toHaveLength(0);
  });

  it("creates titled issues with requirement and phase labels, plan-ref identity and dependencies", async () => {
    fake.files.set(
      X,
      plan({ ...XPLAN, phase: "Phase 1", units: [["U1", "First unit"], ["U2", "Second unit"]] }) + "\n- Depends on U1\n",
    );
    await sync();
    const u1 = await byTitle("[X-U1]");
    const r2 = await byTitle("[X-R2]");
    expect(r2.title).toBe("[X-R2] Must do two");
    const names = async (issueId: string) =>
      (
        await db.execute(
          sql`select l.name from issue_labels il join labels l on l.id = il.label_id where il.issue_id = ${issueId}`,
        )
      ).rows.map((r) => (r as { name: string }).name);
    expect(await names(r2.id)).toEqual(["requirement"]);
    expect(await names(u1.id)).toEqual(["phase: Phase 1"]);
    const refs = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, u1.id), eq(issueExternalRefs.system, "plan")));
    expect(refs[0]!.externalId).toBe(`${REPO}:${X}:U1`);
    const milestones = await db.select().from(projectMilestones).where(eq(projectMilestones.workspaceId, t.ws.id));
    expect(milestones.map((m) => m.title).sort()).toEqual(["X plan", "Y plan"]);
    expect(u1.milestoneId).toBe(milestones.find((m) => m.title === "X plan")!.id);
  });

  it("a second sync at the same sha writes nothing and adds no plan_imports row", async () => {
    await sync();
    const snapshot = JSON.stringify(await allIssues());
    const eventCount = (await evs()).length;
    const importCount = (await imports()).length;
    expect(importCount).toBe(2);
    const blobsBefore = fake.calls.blobs.length;

    const again = await sync();
    expect(again.status).toBe("ok");
    expect(again.counts).toMatchObject({ created: 0, updated: 0, canceled: 0 });
    expect(JSON.stringify(await allIssues())).toBe(snapshot);
    expect((await evs()).length).toBe(eventCount);
    expect((await imports()).length).toBe(importCount);
    expect(fake.calls.blobs.length).toBe(blobsBefore);
  });

  it("a plan title change renames its milestone and keeps issue identities", async () => {
    await sync();
    const before = await byTitle("[X-U1]");
    fake.files.set(X, plan({ ...XPLAN, title: "X plan renamed" }));
    await sync();
    const after = await byTitle("[X-U1]");
    expect(after.id).toBe(before.id);
    expect(await allIssues()).toHaveLength(7);
    const m = await db.select().from(projectMilestones).where(eq(projectMilestones.workspaceId, t.ws.id));
    expect(m.map((x) => x.title).sort()).toEqual(["X plan renamed", "Y plan"]);
    expect((await sources()).find((s) => s.path === X)!.scope).toBe("X");
    expect((await imports()).length).toBe(3);
  });

  it("an unchecked box in a later commit moves the issue back to backlog", async () => {
    fake.files.set(X, plan({ ...XPLAN, units: [["U1", "First unit", true], ["U2", "Second unit"], ["U3", "Third unit"]] }));
    await sync();
    expect((await byTitle("[X-U1]")).state).toBe("done");
    fake.files.set(X, plan(XPLAN));
    await sync();
    expect((await byTitle("[X-U1]")).state).toBe("backlog");
  });

  it("requirements close only from a checked line, never from a PR naming them", async () => {
    fake.prs = [mergedPr({ number: 7, title: "feat: it (X-R2)", body: "Closes R2", mergedAt: "2026-12-04T00:00:00.000Z" })];
    await sync();
    expect((await byTitle("[X-R2]")).state).toBe("backlog");
    fake.files.set(X, plan({ ...XPLAN, reqs: [["R1", "Must do one"], ["R2", "Must do two", true]] }));
    await sync();
    expect((await byTitle("[X-R2]")).state).toBe("done");
    expect((await byTitle("[X-R1]")).state).toBe("backlog");
  });

  it("a superseded plan cancels open items and leaves done items done", async () => {
    fake.files.set(X, plan({ ...XPLAN, units: [["U1", "First unit", true], ["U2", "Second unit"], ["U3", "Third unit"]] }));
    await sync();
    fake.files.set(X, plan({ ...XPLAN, status: "superseded", units: [["U1", "First unit", true], ["U2", "Second unit"], ["U3", "Third unit"]] }));
    await sync();
    expect((await byTitle("[X-U1]")).state).toBe("done");
    expect((await byTitle("[X-U2]")).state).toBe("canceled");
    expect((await byTitle("[X-R1]")).state).toBe("canceled");
  });

  it("a landed plan marks every item done", async () => {
    fake.files.set(X, plan({ ...XPLAN, status: "landed" }));
    await sync();
    expect((await byTitle("[X-U2]")).state).toBe("done");
    expect((await byTitle("[X-R1]")).state).toBe("done");
  });

  it("a deleted plan file cancels open items, archives the milestone and sets removed_at", async () => {
    fake.files.set(X, plan({ ...XPLAN, units: [["U1", "First unit", true], ["U2", "Second unit"], ["U3", "Third unit"]] }));
    await sync();
    fake.files.delete(X);
    const res = await sync();
    expect(res.counts.removed).toBe(1);
    expect((await byTitle("[X-U1]")).state).toBe("done");
    expect((await byTitle("[X-U2]")).state).toBe("canceled");
    const src = (await sources()).find((s) => s.path === X)!;
    expect(src.removedAt).not.toBeNull();
    const [m] = await db.select().from(projectMilestones).where(eq(projectMilestones.id, src.milestoneId!));
    expect(m!.done).toBe(true);
    const again = await sync();
    expect(again.counts.removed).toBe(0);
  });

  it("a renamed plan file keeps issue identities and moves its refs", async () => {
    await sync();
    const before = await byTitle("[X-U2]");
    const NEW = "docs/plans/2026-12-09-1000-feat-x-renamed-plan.md";
    fake.files.set(NEW, fake.files.get(X)!);
    fake.files.delete(X);
    const res = await sync();
    expect(res.counts.renamed).toBe(1);
    expect(await allIssues()).toHaveLength(7);
    const after = await byTitle("[X-U2]");
    expect(after.id).toBe(before.id);
    expect(after.state).toBe("backlog");
    const refs = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, after.id), eq(issueExternalRefs.system, "plan")));
    expect(refs[0]!.externalId).toBe(`${REPO}:${NEW}:U2`);
    const src = await sources();
    expect(src.map((s) => s.path).sort()).toEqual([NEW, Y].sort());
    const [m] = await db.select().from(projectMilestones).where(eq(projectMilestones.id, src.find((s) => s.path === NEW)!.milestoneId!));
    expect(m!.sourcePath).toBe(NEW);
  });

  it("a truncated tree cancels nothing and skips removals and rename detection", async () => {
    await sync();
    const before = await byTitle("[X-U2]");
    fake.files.delete(X);
    fake.treeWarnings = [{ code: "tree_truncated", detail: "GitHub truncated the repository tree" }];
    const res = await sync();
    expect(res.counts.removed).toBe(0);
    expect(res.counts.canceled).toBe(0);
    expect(res.warnings.join("\n")).toContain("tree_truncated");
    expect((await byTitle("[X-U2]")).state).toBe(before.state);
    expect((await sources()).find((s) => s.path === X)!.removedAt).toBeNull();
    fake.treeWarnings = [];
    const full = await sync();
    expect(full.counts.removed).toBe(1);
    expect((await byTitle("[X-U2]")).state).toBe("canceled");
  });

  it("a capped tree (too_many_plan_files) also cancels nothing", async () => {
    await sync();
    fake.files.delete(X);
    fake.treeWarnings = [{ code: "too_many_plan_files", detail: "capped" }];
    const res = await sync();
    expect(res.counts.removed).toBe(0);
    expect((await byTitle("[X-U2]")).state).toBe("backlog");
  });

  it("a rename onto a previously removed path keeps the renamed issue identities", async () => {
    await sync();
    const before = await byTitle("[X-U2]");
    fake.files.delete(Y);
    await sync();
    expect((await sources()).find((s) => s.path === Y)!.removedAt).not.toBeNull();
    fake.files.set(Y, fake.files.get(X)!);
    fake.files.delete(X);
    const res = await sync();
    expect(res.status).toBe("ok");
    expect(res.counts.renamed).toBe(1);
    const after = (await allIssues()).find((i) => i.id === before.id)!;
    expect(after.state).toBe("backlog");
    const refs = await db.select().from(issueExternalRefs).where(and(eq(issueExternalRefs.issueId, before.id), eq(issueExternalRefs.system, "plan")));
    expect(refs[0]!.externalId).toBe(`${REPO}:${Y}:U2`);
    const live = (await sources()).find((s) => s.path === Y)!;
    expect(live.removedAt).toBeNull();
    const milestones = await db.select().from(projectMilestones).where(and(eq(projectMilestones.sourceRepoId, repoId), eq(projectMilestones.sourcePath, Y)));
    expect(milestones).toHaveLength(1);
    expect(milestones[0]!.id).toBe(live.milestoneId);
  });

  it("a roadmap-only repo gets a Roadmap milestone and no unit issues", async () => {
    fake.files.clear();
    fake.files.set(
      "ROADMAP.md",
      ["# Roadmap", "", "## Now", "", "- [x] Ship the thing", "- [ ] Write the docs", "", "## Later", "", "- [ ] Rewrite it"].join("\n"),
    );
    const res = await sync();
    expect(res.status).toBe("ok");
    const rows = await allIssues();
    expect(rows.map((r) => r.title).sort()).toEqual(["Rewrite it", "Ship the thing", "Write the docs"]);
    expect(rows.find((r) => r.title === "Ship the thing")!.state).toBe("done");
    const m = await db.select().from(projectMilestones).where(eq(projectMilestones.workspaceId, t.ws.id));
    expect(m.map((x) => x.title)).toEqual(["Roadmap"]);
    expect(rows.every((r) => !/\[\w+-U\d+\]/.test(r.title))).toBe(true);
    expect(fake.calls.prSince).toHaveLength(0);

    fake.files.set(
      "ROADMAP.md",
      ["# Roadmap", "", "## Now", "", "- [x] Ship the thing", "- [x] Write the docs", "", "## Later", "", "- [ ] Rewrite it again"].join("\n"),
    );
    const before = (await allIssues()).find((r) => r.title === "Rewrite it")!;
    await sync();
    const after = (await allIssues()).find((r) => r.id === before.id)!;
    expect(after.title).toBe("Rewrite it again");
    expect((await allIssues()).find((r) => r.title === "Write the docs")!.state).toBe("done");
    expect(await allIssues()).toHaveLength(3);
  });

  it("a repo with no plan files or roadmap ends no_sources and creates no project", async () => {
    fake.files.clear();
    const res = await sync();
    expect(res.status).toBe("no_sources");
    expect(await db.select().from(projects).where(eq(projects.workspaceId, t.ws.id))).toHaveLength(0);
    expect((await repoRow()).syncStatus).toBe("no_sources");
    expect((await repoRow()).lastSyncedSha).toBe(fake.head);
  });

  it("overwrites a hand-edited description and keeps a label a user added", async () => {
    await sync();
    const u1 = await byTitle("[X-U1]");
    await db.update(issues).set({ description: "hand edit", title: "hand title", state: "done" }).where(eq(issues.id, u1.id));
    const [custom] = await db.execute(sql`insert into labels (workspace_id, name, color) values (${t.ws.id}, 'mine', '#fff') returning id`).then((r) => r.rows as { id: string }[]);
    await db.execute(sql`insert into issue_labels (issue_id, label_id) values (${u1.id}, ${custom!.id})`);
    fake.files.set(X, plan({ ...XPLAN, units: [["U1", "First unit"], ["U2", "Second unit"], ["U3", "Third unit changed"]] }));
    await sync();
    const after = await byTitle("[X-U1]");
    expect(after.description).toContain("Goal of U1.");
    expect(after.title).toBe("[X-U1] First unit");
    expect(after.state).toBe("backlog");
    const labelNames = (
      await db.execute(sql`select l.name from issue_labels il join labels l on l.id = il.label_id where il.issue_id = ${u1.id}`)
    ).rows.map((r) => (r as { name: string }).name);
    expect(labelNames).toContain("mine");
  });

  it("never reads or writes another workspace's rows", async () => {
    const other = await seedTenant("rs-b", "RSB");
    const otherRepo = await seedRepo(other);
    const otherSync = await syncRepo(deps, { workspaceId: other.ws.id, repoId: otherRepo.id });
    expect(otherSync.status).toBe("ok");
    expect(await allIssues()).toHaveLength(0);

    // tenant A's repo id under tenant B's workspace is not found and writes nothing
    const probe = await syncRepo(deps, { workspaceId: other.ws.id, repoId });
    expect(probe.status).toBe("failed");
    expect(probe.code).toBe("repo_not_found");
    expect(await allIssues()).toHaveLength(0);
    expect((await repoRow()).syncStatus).toBe("never_synced");

    await sync();
    const bIssues = await db.select().from(issues).where(eq(issues.workspaceId, other.ws.id));
    expect(bIssues).toHaveLength(7);
    expect(bIssues.every((i) => i.workspaceId === other.ws.id)).toBe(true);
    expect(await allIssues()).toHaveLength(7);
    const refs = await db.select().from(issueExternalRefs).where(eq(issueExternalRefs.workspaceId, other.ws.id));
    expect(refs.every((r) => bIssues.some((i) => i.id === r.issueId))).toBe(true);
  });

  it("callers cannot assert the repo-sync actor through any route", async () => {
    const { app } = await import("../index.js");
    const body = JSON.stringify({ project: "x", plan: { scope: "A", source: { repo: REPO, path: X, sha: "abc1234" }, markdown: "# t" } });
    for (const token of [t.pats.write, t.agentKeys.write]) {
      for (const type of ["system", "system:repo-sync"]) {
        const res = await app.fetch(
          new Request(`http://api.test/v1/workspaces/${t.ws.slug}/import/plan`, {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${token}`, "x-actor-type": type, "x-actor-id": "system:repo-sync" },
            body,
          }),
        );
        expect(res.status).toBe(403);
      }
    }
    const { applySyncedPlan } = await import("../services/plan-import.js");
    await expect(
      applySyncedPlan(
        { workspaceId: t.ws.id, actor: { type: "system", id: null }, humanStaff: true },
        {
          projectId: "x", teamId: "x", repoId: "x", repo: REPO, path: X, sha: "a", kind: "plan", scope: "X", planTitle: null, status: null,
          milestoneTitle: "m", adoptMilestoneByTitle: false, blobSha: "b", warnings: [], items: [], recordImport: false,
        },
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN_ACTOR" });
  });

  it("a file over 500 items is skipped with a warning and the rest still sync", async () => {
    const big = plan({ title: "Big", reqs: Array.from({ length: 501 }, (_, i) => [`R${i + 1}`, `req ${i + 1}`] as [string, string]) });
    fake.files.set(X, big);
    const res = await sync();
    expect(res.status).toBe("ok");
    const src = (await sources()).find((s) => s.path === X)!;
    expect(src.warnings.some((w) => w.includes("501 items exceeds"))).toBe(true);
    expect(src.milestoneId).toBeNull();
    expect((await allIssues()).filter((i) => i.title.startsWith("[X-"))).toHaveLength(0);
    expect((await allIssues()).filter((i) => i.title.startsWith("[Y-"))).toHaveLength(2);
    const again = await sync();
    expect(again.counts.skipped).toBe(0);
  });

  it("skips files past the 4 MB per-sync total and retries them next sync", async () => {
    const pad = "x".repeat(1_900_000);
    const mk = (name: string) => `${plan({ title: name, units: [["U1", name]] })}\n<!-- ${pad} -->\n`;
    fake.files.clear();
    const A = "docs/plans/2026-12-01-1000-feat-a-plan.md";
    const B = "docs/plans/2026-12-02-1000-feat-b-plan.md";
    const C = "docs/plans/2026-12-03-1000-feat-c-plan.md";
    fake.files.set(A, mk("A plan"));
    fake.files.set(B, mk("B plan"));
    fake.files.set(C, mk("C plan"));
    await sync();
    const src = await sources();
    const c = src.find((s) => s.path === C)!;
    expect(c.blobSha).toBeNull();
    expect(c.warnings.some((w) => w.includes("4 MB"))).toBe(true);
    expect((await allIssues()).map((i) => i.title).sort()).toEqual(["[A-U1] A plan", "[B-U1] B plan"]);
    fake.files.delete(A);
    fake.files.delete(B);
    await sync();
    expect((await allIssues()).some((i) => i.title.startsWith("[C-U1]"))).toBe(true);
  });

  it("AE2: a bare U3 in two plans with no disambiguator changes nothing and warns", async () => {
    fake.files.set(X, plan({ title: "X plan", units: [["U3", "X three"]] }));
    fake.files.set(Y, plan({ title: "Y plan", units: [["U3", "Y three"]] }));
    fake.prs = [mergedPr({ number: 12, title: "fix: stuff (U3)", mergedAt: "2026-12-04T00:00:00.000Z" })];
    fake.prFiles.set(12, ["src/app.ts"]);
    await sync();
    expect((await byTitle("[X-U3]")).state).toBe("backlog");
    expect((await byTitle("[Y-U3]")).state).toBe("backlog");
    const warns = (await sources()).flatMap((s) => s.warnings);
    expect(warns.some((w) => w.includes("ambiguous_unit_ref") && w.includes("#12"))).toBe(true);
  });

  it("assigns scope from frontmatter, then a prior manual import, then the filename slug", async () => {
    fake.files.set(X, plan({ ...XPLAN, scope: "kp" }));
    // a manual import of Y once used the scope QQ
    const team = t.team.id;
    const [prior] = await db
      .insert(issues)
      .values({ workspaceId: t.ws.id, teamId: team, key: "RSY-900001", number: 900001, title: "[QQ-U1] Y first", description: "d" })
      .returning();
    await db.insert(issueExternalRefs).values({ workspaceId: t.ws.id, issueId: prior!.id, system: "plan", externalId: `${REPO}:${Y}:U1` });
    await sync();
    const scopes = Object.fromEntries((await sources()).map((s) => [s.path, s.scope]));
    expect(scopes[X]).toBe("KP");
    expect(scopes[Y]).toBe("QQ");
    expect((await byTitle("[QQ-U1]")).id).toBe(prior!.id);
    fake.files.set("docs/plans/2026-12-03-1000-feat-show-site-overhaul-plan.md", plan({ title: "Show", units: [["U1", "s"]] }));
    await sync();
    expect((await sources()).find((s) => s.path.includes("show-site"))!.scope).toBe("SSO");
  });

  it("a rate limit stores the status and leaves every row untouched", async () => {
    await sync();
    const snapshot = JSON.stringify(await allIssues());
    const sourceSnapshot = JSON.stringify(await sources());
    fake.files.set(X, plan({ ...XPLAN, units: [["U1", "First unit", true], ["U2", "Renamed unit"], ["U3", "Third unit"]] }));
    fake.files.set(Y, plan({ ...YPLAN, units: [["U1", "Y first", true], ["U2", "Y second"]] }));
    fake.failBlobFrom = 2;
    const res = await sync();
    expect(res.status).toBe("rate_limited");
    const row = await repoRow();
    expect(row.syncStatus).toBe("rate_limited");
    expect(row.syncErrorCode).toBe("rate_limited");
    expect(row.nextSyncAt?.toISOString()).toBe("2026-12-09T00:00:00.000Z");
    expect(row.syncAttempts).toBe(1);
    expect(JSON.stringify(await allIssues())).toBe(snapshot);
    expect(JSON.stringify(await sources())).toBe(sourceSnapshot);

    fake.failBlobFrom = null;
    const ok = await sync();
    expect(ok.status).toBe("ok");
    expect((await repoRow()).syncAttempts).toBe(0);
    expect((await byTitle("[X-U1]")).state).toBe("done");
  });

  it("a first sync that fails creates no project and records the error code only", async () => {
    fake.failWith = { ok: false, reason: "error", status: 502 };
    const res = await sync();
    expect(res.status).toBe("failed");
    expect(res.code).toBe("github_502");
    expect(await db.select().from(projects).where(eq(projects.workspaceId, t.ws.id))).toHaveLength(0);
    const row = await repoRow();
    expect(row.syncStatus).toBe("failed");
    expect(row.syncErrorCode).toBe("github_502");
    expect(row.lastSyncedSha).toBeNull();
  });

  it("clears pending_sha only when it matches the synced sha", async () => {
    await db.update(githubRepos).set({ pendingSha: "c".repeat(40) }).where(eq(githubRepos.id, repoId));
    await sync();
    expect((await repoRow()).pendingSha).toBe("c".repeat(40));
    await sync("c".repeat(40));
    expect((await repoRow()).pendingSha).toBeNull();
  });

  it("refuses a repo that is not sync-enabled", async () => {
    await db.update(githubRepos).set({ syncEnabled: false }).where(eq(githubRepos.id, repoId));
    const res = await sync();
    expect(res.code).toBe("sync_disabled");
    expect(await allIssues()).toHaveLength(0);
  });
});
