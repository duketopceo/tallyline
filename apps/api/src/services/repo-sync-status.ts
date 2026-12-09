import { and, eq, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { githubRepos, repoPlanSources } from "../db/schema.js";
import { parsePlanRefId } from "./plan-import.js";
import { ownerAllowed } from "./repo-sync-sweep.js";

// Read side of repo roadmap sync (R14). Every function here is workspace
// scoped and issues a fixed number of queries however many plans a repo has.

export type RepoSyncState = "disabled" | "never_synced" | "syncing" | "ok" | "no_sources" | "failed" | "rate_limited";
export type EvidenceSource = "plan_status" | "checkbox" | "merged_pr" | "none";

export interface ItemEvidence {
  source: EvidenceSource;
  prNumber?: number;
  mergeSha?: string;
  mergedAt?: string;
}

export interface StatusItem {
  /** the item's id inside its plan: U3, R2, or the roadmap key */
  id: string;
  issueId: string;
  issueKey: string;
  title: string;
  state: string;
  evidence: ItemEvidence;
}

export interface Progress {
  done: number;
  total: number;
}

export interface StatusPlan {
  path: string;
  kind: "plan" | "roadmap";
  scope: string;
  title: string | null;
  status: string | null;
  milestoneId: string | null;
  removedAt: Date | null;
  warnings: string[];
  units: Progress;
  requirements: Progress;
  items?: StatusItem[];
}

export interface RepoSyncStatusView {
  repo: string;
  status: RepoSyncState;
  lastSyncedSha: string | null;
  syncedAt: Date | null;
  errorCode: string | null;
  stale: boolean;
  projectId: string | null;
  plans: StatusPlan[];
}

type RepoRow = typeof githubRepos.$inferSelect;
type SourceRow = typeof repoPlanSources.$inferSelect;

const STATES = new Set<string>(["never_synced", "syncing", "ok", "no_sources", "failed", "rate_limited"]);
const UNIT_ID = /^U\d+$/;
const REQ_ID = /^R\d+$/;

export function repoSyncState(repo: Pick<RepoRow, "syncEnabled" | "syncStatus">): RepoSyncState {
  if (!repo.syncEnabled) return "disabled";
  return STATES.has(repo.syncStatus) ? (repo.syncStatus as RepoSyncState) : "never_synced";
}

/**
 * The head commit is not known here (that costs a GitHub call), so stale means
 * what Tallyline itself can see: a sync is queued, or a retry time has passed.
 * A live lease (syncing, next_sync_at in the future) is not stale.
 */
export function repoSyncStale(
  repo: Pick<RepoRow, "syncEnabled" | "pendingSha" | "nextSyncAt">,
  nowMs: number,
): boolean {
  if (!repo.syncEnabled) return false;
  if (repo.pendingSha !== null) return true;
  return repo.nextSyncAt !== null && repo.nextSyncAt.getTime() <= nowMs;
}

interface ItemRow {
  external_id: string;
  issue_id: string;
  key: string;
  title: string;
  state: string;
}

interface PrRow {
  issue_id: string;
  meta: Record<string, unknown> | null;
}

interface Pr {
  number: number;
  mergeSha: string | null;
  mergedAt: string;
}

interface Collected {
  path: string;
  id: string;
  issueId: string;
  issueKey: string;
  title: string;
  state: string;
  prs: Pr[];
}

/**
 * Where an item's done state came from, derived from what the sync stored:
 * the plan source status (landed, superseded), a merged PR ref written by the
 * sync, or otherwise the plan's own checked box. A checked box and a PR cannot
 * be told apart once both exist, so a stored PR is reported (it carries more).
 */
function evidenceOf(planStatus: string | null, item: Collected): ItemEvidence {
  const status = (planStatus ?? "").trim().toLowerCase();
  if ((status === "landed" && item.state === "done") || (status === "superseded" && item.state === "canceled")) {
    return { source: "plan_status" };
  }
  if (item.state !== "done") return { source: "none" };
  const pr = [...item.prs].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt) || b.number - a.number)[0];
  if (pr) {
    return {
      source: "merged_pr",
      prNumber: pr.number,
      ...(pr.mergeSha ? { mergeSha: pr.mergeSha } : {}),
      mergedAt: pr.mergedAt,
    };
  }
  return { source: "checkbox" };
}

const rank = (id: string) => {
  const n = Number(id.slice(1));
  if (UNIT_ID.test(id)) return [0, n] as const;
  if (REQ_ID.test(id)) return [1, n] as const;
  return [2, 0] as const;
};

function sortItems(a: { id: string }, b: { id: string }): number {
  const [ga, na] = rank(a.id);
  const [gb, nb] = rank(b.id);
  return ga - gb || na - nb || a.id.localeCompare(b.id);
}

const counted = (state: string) => state !== "canceled" && state !== "duplicate";

function progress(items: Collected[], pick: (c: Collected) => boolean): Progress {
  const rows = items.filter((i) => pick(i) && counted(i.state));
  return { total: rows.length, done: rows.filter((i) => i.state === "done").length };
}

const planOrder = (a: SourceRow, b: SourceRow) =>
  (a.kind === "roadmap" ? 1 : 0) - (b.kind === "roadmap" ? 1 : 0) || a.path.localeCompare(b.path);

/** Mirrored items of one repo, grouped by plan path, in two queries. */
async function loadItems(workspaceId: string, repoFullName: string): Promise<Map<string, Collected[]>> {
  const prefix = `${repoFullName}:`;
  const [itemRes, prRes] = await Promise.all([
    db.execute(sql`
      select r.external_id, i.id as issue_id, i.key, i.title, i.state
      from issue_external_refs r
      join issues i on i.id = r.issue_id and i.workspace_id = ${workspaceId}
      where r.workspace_id = ${workspaceId} and r.system = 'plan'
        and r.meta->>'via' = 'repo_sync'
        and starts_with(r.external_id, ${prefix})
    `),
    db.execute(sql`
      select pr.issue_id, pr.meta
      from issue_external_refs pr
      where pr.workspace_id = ${workspaceId} and pr.system = 'github_pr'
        and pr.meta->>'via' = 'repo_sync'
        and pr.issue_id in (
          select p.issue_id from issue_external_refs p
          where p.workspace_id = ${workspaceId} and p.system = 'plan'
            and p.meta->>'via' = 'repo_sync'
            and starts_with(p.external_id, ${prefix})
        )
    `),
  ]);

  const prsOf = new Map<string, Pr[]>();
  for (const row of prRes.rows as unknown as PrRow[]) {
    const m = row.meta;
    if (!m || typeof m.number !== "number" || typeof m.mergedAt !== "string") continue;
    const list = prsOf.get(row.issue_id) ?? [];
    list.push({ number: m.number, mergeSha: typeof m.mergeSha === "string" ? m.mergeSha : null, mergedAt: m.mergedAt });
    prsOf.set(row.issue_id, list);
  }

  const out = new Map<string, Collected[]>();
  for (const row of itemRes.rows as unknown as ItemRow[]) {
    const ref = parsePlanRefId(row.external_id);
    if (!ref) continue;
    const list = out.get(ref.path) ?? [];
    list.push({
      path: ref.path,
      id: ref.unitId,
      issueId: row.issue_id,
      issueKey: row.key,
      title: row.title,
      state: row.state,
      prs: prsOf.get(row.issue_id) ?? [],
    });
    out.set(ref.path, list);
  }
  return out;
}

/** Status of one repo of a workspace, or null when the id is not that workspace's repo. */
export async function repoSyncStatus(
  workspaceId: string,
  repoRowId: string,
  detail: "summary" | "items",
  nowMs: number,
): Promise<RepoSyncStatusView | null> {
  const [repo] = await db
    .select()
    .from(githubRepos)
    .where(and(eq(githubRepos.id, repoRowId), eq(githubRepos.workspaceId, workspaceId)));
  if (!repo) return null;

  const [sources, byPath] = await Promise.all([
    db
      .select()
      .from(repoPlanSources)
      .where(and(eq(repoPlanSources.workspaceId, workspaceId), eq(repoPlanSources.repoId, repo.id))),
    loadItems(workspaceId, repo.fullName),
  ]);

  const plans: StatusPlan[] = [...sources].sort(planOrder).map((s) => {
    const items = byPath.get(s.path) ?? [];
    // a roadmap has one kind of item; they are reported as its units
    const isUnit = (c: Collected) => (s.kind === "roadmap" ? !REQ_ID.test(c.id) : UNIT_ID.test(c.id));
    const plan: StatusPlan = {
      path: s.path,
      kind: s.kind,
      scope: s.scope,
      title: s.title,
      status: s.status,
      milestoneId: s.milestoneId,
      removedAt: s.removedAt,
      warnings: s.warnings,
      units: progress(items, isUnit),
      requirements: progress(items, (c) => s.kind === "plan" && REQ_ID.test(c.id)),
    };
    if (detail === "items") {
      plan.items = [...items].sort(sortItems).map((c) => ({
        id: c.id,
        issueId: c.issueId,
        issueKey: c.issueKey,
        title: c.title,
        state: c.state,
        evidence: evidenceOf(s.status, c),
      }));
    }
    return plan;
  });

  return {
    repo: repo.fullName,
    status: repoSyncState(repo),
    lastSyncedSha: repo.lastSyncedSha,
    syncedAt: repo.syncedAt,
    errorCode: repo.syncErrorCode,
    stale: repoSyncStale(repo, nowMs),
    projectId: repo.projectId,
    plans,
  };
}

/** Live parse and PR warnings per repo for a whole workspace, in one query. */
export async function warningCountsByRepo(workspaceId: string): Promise<Map<string, number>> {
  const res = await db.execute(sql`
    select repo_id, coalesce(sum(jsonb_array_length(warnings)), 0)::int as n
    from repo_plan_sources
    where workspace_id = ${workspaceId} and removed_at is null
    group by repo_id
  `);
  return new Map((res.rows as unknown as { repo_id: string; n: number }[]).map((r) => [r.repo_id, r.n]));
}

/** Sync fields added to each row of GET /github/repos. The pending marker itself never leaves. */
export function repoListSyncFields(
  repo: RepoRow,
  allowedOwners: readonly string[],
  warningCount: number,
  nowMs: number,
) {
  const { pendingSha, ...rest } = repo;
  return {
    ...rest,
    syncStatus: repoSyncState(repo),
    pendingShaPresent: pendingSha !== null,
    stale: repoSyncStale(repo, nowMs),
    warningCount,
    ownerAllowed: ownerAllowed(repo.fullName, allowedOwners),
  };
}
