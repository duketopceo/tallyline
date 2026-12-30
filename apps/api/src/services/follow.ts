// Follow read model (Design v1, KTD6, KTD13, KTD16): one project, everything
// the Follow screen shows from Tallyline's own database. GitHub-backed data
// (CI, versions) is served by separate calls so a GitHub failure cannot fail
// this read.
//
// Every query is scoped by workspace_id, the project is resolved with
// getWorkspaceProject first, and the number of queries does not depend on the
// number of plans, units, runs or pull requests.
import { and, asc, desc, eq, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import type {
  FollowCi,
  FollowCore,
  FollowPullRequest,
  FollowRun,
  FollowUnit,
  FollowUnitState,
  FollowVersions,
  IssueState,
} from "@tallyline/types";
import { db } from "../db/client.js";
import {
  agents,
  agentSessions,
  githubRepos,
  issueExternalRefs,
  issues,
  planImports,
  projectMilestones,
  projects,
} from "../db/schema.js";
import { HttpError } from "../lib/errors.js";
import { clock } from "./clock.js";
import { createGithubReads, parsePullUrl, pullUrl, type BoundRepo, type GithubReads } from "./github-reads.js";
import { githubApiFetch, installationToken } from "./github-sync.js";
import { parsePlanRefId, planRefPrefix } from "./plan-import.js";
import { getWorkspaceProject } from "./repo-projects.js";

export const STUCK_AFTER_MS = 15 * 60_000;
export const RECENT_WINDOW_MS = 24 * 60 * 60_000;
const MAX_RUNS = 300;
const MAX_PR_REFS = 500;
const LIVE = ["pending", "active", "stopping"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const defaultReads = () =>
  createGithubReads({ fetch: githubApiFetch, now: () => clock.ms(), token: installationToken });

// Follow uses only the CI, versions and clear readers; the repo-sync readers stay out of its test stubs.
type FollowReads = Pick<GithubReads, "ci" | "versions" | "clear">;

let reads: FollowReads = defaultReads();

/** test hook: swap the GitHub reader (null restores the real one) */
export function setGithubReadsForTests(replacement: FollowReads | null): void {
  reads = replacement ?? defaultReads();
}

const UNIT_STATE: Record<IssueState, FollowUnitState> = {
  triage: "triage",
  backlog: "queued",
  todo: "queued",
  in_progress: "running",
  in_review: "in_review",
  done: "done",
  canceled: "dropped",
  duplicate: "dropped",
};

/** The project, or 404: another workspace's id looks the same as a missing one. */
async function projectOr404(workspaceId: string, projectId: string) {
  if (!UUID.test(projectId)) throw new HttpError(404, "NOT_FOUND", "project not found");
  try {
    return await getWorkspaceProject(workspaceId, projectId);
  } catch (err) {
    if (err instanceof HttpError && err.code === "INVALID_PROJECT") {
      throw new HttpError(404, "NOT_FOUND", "project not found");
    }
    throw err;
  }
}

async function boundRepos(workspaceId: string, projectId: string): Promise<BoundRepo[]> {
  const rows = await db
    .select({ fullName: githubRepos.fullName, installationId: githubRepos.installationId })
    .from(githubRepos)
    .where(
      and(
        eq(githubRepos.workspaceId, workspaceId),
        eq(githubRepos.projectId, projectId),
        eq(githubRepos.enabled, true),
        isNotNull(githubRepos.installationId),
      ),
    )
    .orderBy(asc(githubRepos.fullName));
  return rows.map((r) => ({ fullName: r.fullName, installationId: r.installationId! }));
}

const unitOrder = (id: string) => Number(/\d+/.exec(id)?.[0] ?? Number.MAX_SAFE_INTEGER);
const baseName = (path: string) => path.split("/").pop() ?? path;
const isoOf = (d: Date | null | undefined) => (d ? d.toISOString() : null);

interface RefIssue {
  repo: string;
  path: string;
  unitId: string;
  issueId: string;
  key: string;
  title: string;
  state: IssueState;
  projectId: string | null;
  projectName: string | null;
}

/** `github_pr` links and repo-sync `plan_pr` evidence on the project's issues, newest first. */
function prLinkRows(workspaceId: string, projectId: string) {
  return db
    .select({
      issueId: issueExternalRefs.issueId,
      system: issueExternalRefs.system,
      url: issueExternalRefs.url,
      meta: issueExternalRefs.meta,
    })
    .from(issueExternalRefs)
    .innerJoin(issues, and(eq(issues.id, issueExternalRefs.issueId), eq(issues.workspaceId, workspaceId)))
    .where(
      and(
        eq(issueExternalRefs.workspaceId, workspaceId),
        inArray(issueExternalRefs.system, ["github_pr", "plan_pr"]),
        eq(issues.projectId, projectId),
      ),
    )
    .orderBy(desc(issueExternalRefs.createdAt))
    .limit(MAX_PR_REFS);
}

export async function followCore(workspaceId: string, projectId: string): Promise<FollowCore> {
  const project = await projectOr404(workspaceId, projectId);
  const now = clock.now();
  const cutoff = new Date(now.getTime() - RECENT_WINDOW_MS);

  const latestImports = await db
    .selectDistinctOn([planImports.repo, planImports.path])
    .from(planImports)
    .where(and(eq(planImports.workspaceId, workspaceId), eq(planImports.projectId, project.id)))
    .orderBy(planImports.repo, planImports.path, desc(planImports.importedAt));

  // plan refs: issues in this project, plus issues that left it but still
  // carry a ref under a path this project imported
  const prefixes = latestImports.map((i) => planRefPrefix(i.repo, i.path));
  const movedAway = prefixes.map((p) => sql`starts_with(${issueExternalRefs.externalId}, ${p})`);

  const [refRows, runRows, prRefRows, milestoneRows, repos] = await Promise.all([
    db
      .select({
        externalId: issueExternalRefs.externalId,
        issueId: issues.id,
        key: issues.key,
        title: issues.title,
        state: issues.state,
        projectId: issues.projectId,
        projectName: projects.name,
      })
      .from(issueExternalRefs)
      .innerJoin(issues, and(eq(issues.id, issueExternalRefs.issueId), eq(issues.workspaceId, workspaceId)))
      .leftJoin(projects, and(eq(projects.id, issues.projectId), eq(projects.workspaceId, workspaceId)))
      .where(
        and(
          eq(issueExternalRefs.workspaceId, workspaceId),
          eq(issueExternalRefs.system, "plan"),
          or(eq(issues.projectId, project.id), ...movedAway),
        ),
      ),
    db
      .select({
        id: agentSessions.id,
        issueId: agentSessions.issueId,
        status: agentSessions.status,
        agentName: agents.name,
        issueKey: issues.key,
        issueTitle: issues.title,
        pullRequests: agentSessions.pullRequests,
        createdAt: agentSessions.createdAt,
        lastActivityAt: agentSessions.lastActivityAt,
        endedAt: agentSessions.endedAt,
        question: sql<string | null>`case when ${agentSessions.status} = 'awaitingInput' then (
          select a.content ->> 'body' from agent_activities a
          where a.session_id = ${agentSessions.id} and a.workspace_id = ${workspaceId} and a.type = 'elicitation'
          order by a.id desc limit 1
        ) end`,
      })
      .from(agentSessions)
      .innerJoin(issues, and(eq(issues.id, agentSessions.issueId), eq(issues.workspaceId, workspaceId)))
      .innerJoin(agents, and(eq(agents.id, agentSessions.agentId), eq(agents.workspaceId, workspaceId)))
      .where(
        and(
          eq(agentSessions.workspaceId, workspaceId),
          eq(issues.projectId, project.id),
          or(
            inArray(agentSessions.status, [...LIVE, "awaitingInput"]),
            gte(sql`coalesce(${agentSessions.endedAt}, ${agentSessions.lastActivityAt}, ${agentSessions.createdAt})`, cutoff),
          ),
        ),
      )
      .orderBy(desc(agentSessions.createdAt))
      .limit(MAX_RUNS),
    prLinkRows(workspaceId, project.id),
    db
      .select({
        id: projectMilestones.id,
        title: projectMilestones.title,
        targetDate: projectMilestones.targetDate,
        done: projectMilestones.done,
        total: sql<number>`count(${issues.id}) filter (where ${issues.state} not in ('canceled', 'duplicate'))::int`,
        completed: sql<number>`count(${issues.id}) filter (where ${issues.state} = 'done')::int`,
      })
      .from(projectMilestones)
      .leftJoin(issues, and(eq(issues.milestoneId, projectMilestones.id), eq(issues.workspaceId, workspaceId)))
      .where(and(eq(projectMilestones.workspaceId, workspaceId), eq(projectMilestones.projectId, project.id)))
      .groupBy(projectMilestones.id)
      .orderBy(asc(projectMilestones.sortOrder), asc(projectMilestones.createdAt)),
    boundRepos(workspaceId, project.id),
  ]);

  // ── plans ──────────────────────────────────────────────────────
  const refs: RefIssue[] = [];
  for (const r of refRows) {
    const p = parsePlanRefId(r.externalId);
    if (!p) continue;
    refs.push({
      ...p,
      issueId: r.issueId,
      key: r.key,
      title: r.title,
      state: r.state,
      projectId: r.projectId,
      projectName: r.projectName,
    });
  }
  const planKey = (repo: string, path: string) => `${repo}:${path}`;
  const importByPlan = new Map(latestImports.map((i) => [planKey(i.repo, i.path), i]));
  const refsByPlan = new Map<string, RefIssue[]>();
  for (const r of refs) {
    // only refs this project can see: its own issues, or a path it imported
    if (r.projectId !== project.id && !importByPlan.has(planKey(r.repo, r.path))) continue;
    const k = planKey(r.repo, r.path);
    refsByPlan.set(k, [...(refsByPlan.get(k) ?? []), r]);
  }

  const issueUnit = new Map<string, { planPath: string; unitId: string }>();
  for (const r of refs) if (r.projectId === project.id) issueUnit.set(r.issueId, { planPath: r.path, unitId: r.unitId });

  // ── runs ───────────────────────────────────────────────────────
  const runs: FollowRun[] = [];
  const liveByIssue = new Map<string, string>();
  const runsByPr = new Map<string, string[]>();
  const sessionPrs: { ref: { repo: string; number: number }; issueId: string }[] = [];
  for (const s of runRows) {
    const lastActivityAt = s.lastActivityAt ?? s.createdAt;
    const group: FollowRun["group"] =
      s.status === "awaitingInput"
        ? "pinned"
        : (LIVE as readonly string[]).includes(s.status)
          ? "live"
          : "recent";
    const link = issueUnit.get(s.issueId);
    runs.push({
      id: s.id,
      status: s.status,
      agentName: s.agentName,
      issueKey: s.issueKey,
      issueTitle: s.issueTitle,
      planPath: link?.planPath ?? null,
      unitId: link?.unitId ?? null,
      startedAt: s.createdAt.toISOString(),
      lastActivityAt: lastActivityAt.toISOString(),
      endedAt: isoOf(s.endedAt),
      group,
      stuck: s.status === "pending" && now.getTime() - s.createdAt.getTime() > STUCK_AFTER_MS,
      question: s.status === "awaitingInput" ? (s.question ?? null) : null,
    });
    if (group !== "recent" && !liveByIssue.has(s.issueId)) liveByIssue.set(s.issueId, s.id);
    for (const url of s.pullRequests ?? []) {
      const ref = parsePullUrl(url);
      if (!ref) continue;
      sessionPrs.push({ ref, issueId: s.issueId });
      const id = `${ref.repo.toLowerCase()}#${ref.number}`;
      runsByPr.set(id, [...(runsByPr.get(id) ?? []), s.id]);
    }
  }
  const groupRank = { pinned: 0, live: 1, recent: 2 } as const;
  const stamp = (r: FollowRun) => Date.parse(r.endedAt ?? r.lastActivityAt);
  runs.sort((a, b) => groupRank[a.group] - groupRank[b.group] || stamp(b) - stamp(a));
  const runsOutsidePlan = runs.filter((r) => r.planPath === null).map((r) => r.id);

  const plans: FollowCore["plans"] = [];
  const planKeys = [...new Set([...importByPlan.keys(), ...refsByPlan.keys()])].sort();
  for (const k of planKeys) {
    const imp = importByPlan.get(k);
    const planRefs = refsByPlan.get(k) ?? [];
    const sample = planRefs[0];
    const repo = imp?.repo ?? sample!.repo;
    const path = imp?.path ?? sample!.path;
    const refByUnit = new Map(planRefs.map((r) => [r.unitId, r]));
    const sortedRefs = [...planRefs].sort((a, b) => unitOrder(a.unitId) - unitOrder(b.unitId));
    const toUnit = (
      id: string,
      title: string,
      phase: string | null,
      ref: RefIssue | undefined,
      state: FollowUnitState,
    ): FollowUnit => ({
      id,
      title,
      state,
      issueKey: ref?.key ?? null,
      phase,
      liveRunId: ref ? (liveByIssue.get(ref.issueId) ?? null) : null,
      movedTo: ref && ref.projectId !== project.id ? (ref.projectName ?? null) : null,
    });
    const units: FollowUnit[] = [];
    if (imp) {
      const listed = new Set(imp.units.map((u) => u.id));
      for (const u of imp.units) {
        const ref = refByUnit.get(u.id);
        units.push(toUnit(u.id, u.title, u.phase, ref, ref ? UNIT_STATE[ref.state] : "not_imported"));
      }
      for (const ref of sortedRefs) {
        if (!listed.has(ref.unitId)) units.push(toUnit(ref.unitId, ref.title, null, ref, "removed_from_plan"));
      }
    } else {
      // imported before plan_imports existed: ref-only status, no import record
      for (const ref of sortedRefs) {
        units.push(toUnit(ref.unitId, ref.title, null, ref, UNIT_STATE[ref.state]));
      }
    }
    plans.push({
      path,
      title: imp?.title ?? baseName(path),
      repo,
      latestImport: imp ? { sha: imp.sha, importedAt: imp.importedAt.toISOString() } : null,
      units,
    });
  }

  // ── pull requests ──────────────────────────────────────────────
  const prs = new Map<string, FollowPullRequest>();
  const addPr = (
    ref: { repo: string; number: number },
    issueId: string,
    title: string | null,
    state: FollowPullRequest["state"],
  ) => {
    const id = `${ref.repo.toLowerCase()}#${ref.number}`;
    const existing = prs.get(id);
    const link = issueUnit.get(issueId);
    if (existing) {
      if (existing.state === "unknown" && state !== "unknown") existing.state = state;
      if (title && existing.title === `${ref.repo}#${ref.number}`) existing.title = title;
      if (existing.unitId === null) {
        existing.unitId = link?.unitId ?? null;
        existing.planPath = link?.planPath ?? null;
      }
      return;
    }
    prs.set(id, {
      repo: ref.repo,
      number: ref.number,
      title: title || `${ref.repo}#${ref.number}`,
      state,
      url: pullUrl(ref.repo, ref.number),
      planPath: link?.planPath ?? null,
      unitId: link?.unitId ?? null,
      runIds: runsByPr.get(id) ?? [],
    });
  };
  for (const r of prRefRows) {
    const ref = parsePullUrl(r.url);
    if (!ref) continue;
    const meta = (r.meta ?? {}) as { title?: unknown; state?: unknown };
    const s = r.system === "plan_pr" ? "merged" : meta.state;
    const state: FollowPullRequest["state"] =
      s === "merged" || s === "closed" ? s : s === "open" || s === "draft" ? "open" : "unknown";
    addPr(ref, r.issueId, typeof meta.title === "string" && meta.title ? meta.title.slice(0, 300) : null, state);
  }
  for (const s of sessionPrs) addPr(s.ref, s.issueId, null, "unknown");
  const pullRequests = [...prs.values()].sort((a, b) => a.repo.localeCompare(b.repo) || b.number - a.number);

  // ── milestones ─────────────────────────────────────────────────
  const dateOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  const milestones = milestoneRows.map((m) => ({
    id: m.id,
    title: m.title,
    targetDate: dateOf(m.targetDate),
    progress: { done: m.completed, total: m.total },
  }));
  const current = milestoneRows
    .filter((m) => !m.done)
    .sort((a, b) => (dateOf(a.targetDate) ?? "9999-12-31").localeCompare(dateOf(b.targetDate) ?? "9999-12-31"))[0];

  return {
    project: { id: project.id, name: project.name },
    plans,
    runs,
    runsOutsidePlan,
    pullRequests,
    milestones,
    currentMilestoneId: current?.id ?? null,
    repos: repos.map((r) => ({ repo: r.fullName, installationBound: true })),
    generatedAt: now.toISOString(),
  };
}

/** Pull requests of the project: the PR links on its issues and the PRs its sessions named. */
async function projectPulls(workspaceId: string, projectId: string): Promise<{ repo: string; number: number }[]> {
  const [refRows, sessionRows] = await Promise.all([
    prLinkRows(workspaceId, projectId),
    db
      .select({ pullRequests: agentSessions.pullRequests })
      .from(agentSessions)
      .innerJoin(issues, and(eq(issues.id, agentSessions.issueId), eq(issues.workspaceId, workspaceId)))
      .where(
        and(
          eq(agentSessions.workspaceId, workspaceId),
          eq(issues.projectId, projectId),
          sql`jsonb_array_length(${agentSessions.pullRequests}) > 0`,
        ),
      )
      .orderBy(desc(agentSessions.createdAt))
      .limit(MAX_RUNS),
  ]);
  const out: { repo: string; number: number }[] = [];
  for (const r of refRows) {
    const p = parsePullUrl(r.url);
    if (p) out.push(p);
  }
  for (const s of sessionRows) {
    for (const url of s.pullRequests ?? []) {
      const p = parsePullUrl(url);
      if (p) out.push(p);
    }
  }
  return out;
}

export async function followCi(workspaceId: string, projectId: string): Promise<FollowCi> {
  const project = await projectOr404(workspaceId, projectId);
  const repos = await boundRepos(workspaceId, project.id);
  if (repos.length === 0) return { state: "no-repo", asOf: null, items: [], message: null };
  const pulls = await projectPulls(workspaceId, project.id);
  try {
    return await reads.ci({ workspaceId }, repos, pulls);
  } catch (err) {
    console.error("follow: GitHub CI read failed", err instanceof Error ? err.message : err);
    return { state: "error", asOf: null, items: [], message: "GitHub reads failed" };
  }
}

export async function followVersions(workspaceId: string, projectId: string): Promise<FollowVersions> {
  const project = await projectOr404(workspaceId, projectId);
  const repos = await boundRepos(workspaceId, project.id);
  if (repos.length === 0) return { state: "no-repo", asOf: null, items: [], message: null };
  try {
    return await reads.versions({ workspaceId }, repos);
  } catch (err) {
    console.error("follow: GitHub versions read failed", err instanceof Error ? err.message : err);
    return { state: "error", asOf: null, items: [], message: "GitHub reads failed" };
  }
}
