import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { closeDb, db } from "./client.js";
import { runMigrations } from "./migrate.js";
import {
  githubRepos,
  projectMilestones,
  projects,
  repoPlanSources,
  teams,
  workspaces,
} from "./schema.js";

async function rejects(fn: () => Promise<unknown>, code: string) {
  try {
    await fn();
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    expect(err.cause?.code ?? err.code).toBe(code);
    return;
  }
  throw new Error(`expected rejection with ${code}`);
}

describe("repo roadmap sync schema (0049)", () => {
  let workspaceId: string;
  let projectId: string;
  let repoId: string;

  beforeAll(async () => {
    await runMigrations();
    const slug = `rs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const [ws] = await db
      .insert(workspaces)
      .values({ slug, name: "repo-sync" })
      .returning();
    workspaceId = ws!.id;
    const [team] = await db
      .insert(teams)
      .values({ workspaceId, key: "RS", name: "RS" })
      .returning();
    const [project] = await db
      .insert(projects)
      .values({ workspaceId, teamId: team!.id, name: "P" })
      .returning();
    projectId = project!.id;
    const [repo] = await db
      .insert(githubRepos)
      .values({ workspaceId, fullName: "duketopceo/x" })
      .returning();
    repoId = repo!.id;
  });

  afterAll(async () => {
    await db.delete(repoPlanSources).where(eq(repoPlanSources.workspaceId, workspaceId));
    await db.delete(projectMilestones).where(eq(projectMilestones.workspaceId, workspaceId));
    await db.delete(githubRepos).where(eq(githubRepos.workspaceId, workspaceId));
    await db.delete(projects).where(eq(projects.workspaceId, workspaceId));
    await db.delete(teams).where(eq(teams.workspaceId, workspaceId));
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
    await closeDb();
  });

  it("applies idempotently and gives sync columns their defaults", async () => {
    await runMigrations();
    const [repo] = await db
      .select()
      .from(githubRepos)
      .where(eq(githubRepos.id, repoId));
    expect(repo).toMatchObject({
      syncEnabled: false,
      syncStatus: "disabled",
      syncAttempts: 0,
      pendingSha: null,
      lastSyncedSha: null,
      syncErrorCode: null,
      syncedAt: null,
      nextSyncAt: null,
      lastResyncAt: null,
    });
    const [ws] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));
    expect(ws!.repoSyncAllowedOwners).toEqual([]);
  });

  it("rejects a second source row for the same (workspace, repo, path)", async () => {
    const base = {
      workspaceId,
      repoId,
      path: "docs/plans/a.md",
      kind: "plan" as const,
    };
    const [row] = await db
      .insert(repoPlanSources)
      .values({ ...base, scope: "a" })
      .returning();
    expect(row).toMatchObject({ warnings: [], removedAt: null });
    await rejects(
      () => db.insert(repoPlanSources).values({ ...base, scope: "a2" }),
      "23505",
    );
  });

  it("rejects a second source row reusing a scope within the repo", async () => {
    await db.insert(repoPlanSources).values({
      workspaceId,
      repoId,
      path: "docs/plans/dup-a.md",
      kind: "plan",
      scope: "dup",
    });
    await rejects(
      () =>
        db.insert(repoPlanSources).values({
          workspaceId,
          repoId,
          path: "docs/plans/dup-b.md",
          kind: "plan",
          scope: "dup",
        }),
      "23505",
    );
  });

  it("cascades source rows on repo delete and declares workspace FK as cascade", async () => {
    const [repo] = await db
      .insert(githubRepos)
      .values({ workspaceId, fullName: "duketopceo/y" })
      .returning();
    await db.insert(repoPlanSources).values({
      workspaceId,
      repoId: repo!.id,
      path: "ROADMAP.md",
      kind: "roadmap",
      scope: "roadmap",
    });
    await db.delete(githubRepos).where(eq(githubRepos.id, repo!.id));
    const left = await db
      .select()
      .from(repoPlanSources)
      .where(eq(repoPlanSources.repoId, repo!.id));
    expect(left).toHaveLength(0);

    const fk = await db.execute<{ confdeltype: string }>(sql`
      select c.confdeltype from pg_constraint c
      where c.conrelid = 'repo_plan_sources'::regclass
        and c.contype = 'f'
        and c.confrelid = 'workspaces'::regclass`);
    expect(fk.rows.map((r) => r.confdeltype)).toEqual(["c"]);
  });

  it("enforces one milestone per (project, source) and allows many unsourced", async () => {
    const src = { workspaceId, projectId, sourceRepoId: repoId };
    await db
      .insert(projectMilestones)
      .values({ ...src, title: "M1", sourcePath: "docs/plans/a.md" });
    await rejects(
      () =>
        db
          .insert(projectMilestones)
          .values({ ...src, title: "M2", sourcePath: "docs/plans/a.md" }),
      "23505",
    );
    await db.insert(projectMilestones).values([
      { workspaceId, projectId, title: "U1" },
      { workspaceId, projectId, title: "U2" },
    ]);
  });

  it("nulls the milestone source when the repo row is deleted", async () => {
    const [repo] = await db
      .insert(githubRepos)
      .values({ workspaceId, fullName: "duketopceo/w" })
      .returning();
    const [m] = await db
      .insert(projectMilestones)
      .values({
        workspaceId,
        projectId,
        title: "M-w",
        sourceRepoId: repo!.id,
        sourcePath: "docs/plans/w.md",
      })
      .returning();
    await db.delete(githubRepos).where(eq(githubRepos.id, repo!.id));
    const [after] = await db
      .select()
      .from(projectMilestones)
      .where(eq(projectMilestones.id, m!.id));
    expect(after!.sourceRepoId).toBeNull();
  });

  it("leaves the allowed-owner list empty and the claim generation at zero by default", async () => {
    const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspaceId));
    expect(ws!.repoSyncAllowedOwners).toEqual([]);
    const [repo] = await db.select().from(githubRepos).where(eq(githubRepos.id, repoId));
    expect(repo!.syncClaimGen).toBe(0);
  });

  it("defaults applied_unit_ids to an empty array", async () => {
    const [src] = await db
      .insert(repoPlanSources)
      .values({ workspaceId, repoId, path: "docs/plans/applied.md", kind: "plan", scope: "APPL" })
      .returning();
    expect(src!.appliedUnitIds).toEqual([]);
  });
});
