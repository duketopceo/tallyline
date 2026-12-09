import { and, eq, isNotNull, isNull, or, lte, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { githubRepos, workspaces } from "../db/schema.js";
import { logger } from "../lib/logger.js";
import { clock } from "./clock.js";
import { createGithubReads, type BoundRepo } from "./github-reads.js";
import { githubApiFetch, installationToken } from "./github-sync.js";
import { syncRepo, type RepoSyncDeps } from "./repo-sync.js";

// Repo sync triggers (KTD7). Webhooks only record `pending_sha` on the repo
// row; this sweep does the work. Every tick claims due repos atomically, and
// every reconcile interval it compares each repo's default-branch head with
// the last synced commit so a lost webhook never leaves a repo stale (R8).

/** pending_sha value meaning "sync whatever the head is", used by resync and enabling */
export const PENDING_RESYNC = "resync";
export const SWEEP_INTERVAL_MS = 60_000;
export const RECONCILE_INTERVAL_MS = 15 * 60_000;
export const RESYNC_MIN_INTERVAL_MS = 60_000;
/** a claimed repo is locked this long; a crashed worker's claim expires by itself */
export const SYNC_LEASE_MS = 10 * 60_000;
const CLAIM_BATCH = 10;
const SHA = /^[0-9a-f]{40}$/;
const ZERO_SHA = /^0+$/;

export const repoOwner = (fullName: string): string => fullName.split("/")[0]!.toLowerCase();

export const ownerAllowed = (fullName: string, allowed: readonly string[]): boolean =>
  allowed.some((o) => o.toLowerCase() === repoOwner(fullName));

/** true while a claim on the repo is live: syncing with an unexpired lease */
export const syncInFlight = (row: { syncStatus: string; nextSyncAt: Date | null }, nowMs: number): boolean =>
  row.syncStatus === "syncing" && row.nextSyncAt !== null && row.nextSyncAt.getTime() > nowMs;

const defaultDeps = (): RepoSyncDeps => ({
  reads: createGithubReads({ fetch: githubApiFetch, now: () => clock.ms(), token: installationToken }),
  clock: { ms: () => clock.ms(), now: () => clock.now() },
});

let liveDeps: RepoSyncDeps | null = null;
let lastReconcileMs = 0;

/** test hook: forget the reconcile schedule */
export function resetRepoSyncSweepState(): void {
  lastReconcileMs = 0;
  liveDeps = null;
}

const commitSha = (v: unknown): string | null => (typeof v === "string" && SHA.test(v) && !ZERO_SHA.test(v) ? v : null);

/**
 * Webhook side of the trigger: a push to the default branch, or a PR merged
 * into it, records the commit as pending. No network, no sync. Everything
 * else is ignored.
 */
export async function markRepoSyncPending(
  repo: { id: string; workspaceId: string; syncEnabled: boolean },
  eventType: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  if (!repo.syncEnabled) return false;
  const defaultBranch = (payload.repository as { default_branch?: unknown } | undefined)?.default_branch;
  if (typeof defaultBranch !== "string" || defaultBranch === "") return false;

  let sha: string | null = null;
  if (eventType === "push") {
    if (payload.deleted === true || payload.ref !== `refs/heads/${defaultBranch}`) return false;
    sha = commitSha(payload.after) ?? commitSha((payload.head_commit as { id?: unknown } | undefined)?.id);
  } else if (eventType === "pull_request") {
    const pr = payload.pull_request as { merged?: unknown; merge_commit_sha?: unknown; base?: { ref?: unknown } } | undefined;
    if (payload.action !== "closed" || pr?.merged !== true || pr.base?.ref !== defaultBranch) return false;
    sha = commitSha(pr.merge_commit_sha) ?? PENDING_RESYNC;
  }
  if (!sha) return false;

  await db
    .update(githubRepos)
    .set({ pendingSha: sha })
    .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, repo.workspaceId), eq(githubRepos.syncEnabled, true)));
  return true;
}

interface Claimed {
  id: string;
  workspaceId: string;
  pendingSha: string | null;
  /** the generation this tick's claim holds; every later write is fenced on it */
  claimGen: number;
}

// One statement claims the rows: the inner select locks them (skip locked, so
// concurrent ticks take different repos), the update flips them to syncing and
// leases next_sync_at, and RETURNING hands back only what this tick won.
// Honors backoff (next_sync_at in the future is not due), the connection
// (enabled), the sync flag, and the workspace's allowed-owner list.
async function claimDue(nowMs: number, workspaceId?: string): Promise<Claimed[]> {
  const now = new Date(nowMs).toISOString();
  const lease = new Date(nowMs + SYNC_LEASE_MS).toISOString();
  const res = await db.execute(sql`
    update github_repos r
    set sync_status = 'syncing', next_sync_at = ${lease}::timestamptz, sync_claim_gen = r.sync_claim_gen + 1
    where r.id in (
      select g.id
      from github_repos g
      join workspaces w on w.id = g.workspace_id
      where g.enabled
        and g.sync_enabled
        and (${workspaceId ?? null}::uuid is null or g.workspace_id = ${workspaceId ?? null}::uuid)
        and w.deleted_at is null
        and (g.pending_sha is not null or g.next_sync_at is not null)
        and (g.next_sync_at is null or g.next_sync_at <= ${now}::timestamptz)
        and lower(split_part(g.full_name, '/', 1)) in (
          select lower(o) from unnest(w.repo_sync_allowed_owners) as o
        )
      order by coalesce(g.next_sync_at, g.created_at)
      limit ${CLAIM_BATCH}
      for update of g skip locked
    )
    returning r.id as id, r.workspace_id as "workspaceId", r.pending_sha as "pendingSha", r.sync_claim_gen as "claimGen"
  `);
  return res.rows as unknown as Claimed[];
}

async function failTick(repoId: string, workspaceId: string, claimGen: number, nowMs: number): Promise<void> {
  // the cause is logged by class only: provider errors can carry token text
  await db
    .update(githubRepos)
    .set({
      syncStatus: "failed",
      syncErrorCode: "tick_error",
      syncAttempts: sql`${githubRepos.syncAttempts} + 1`,
      nextSyncAt: sql`${new Date(nowMs).toISOString()}::timestamptz + make_interval(mins => least(power(2, least(${githubRepos.syncAttempts} + 1, 6))::int, 60))`,
    })
    .where(
      and(
        eq(githubRepos.id, repoId),
        eq(githubRepos.workspaceId, workspaceId),
        eq(githubRepos.syncClaimGen, claimGen),
        eq(githubRepos.syncEnabled, true),
      ),
    );
}

async function syncClaimed(deps: RepoSyncDeps, c: Claimed): Promise<boolean> {
  const pinned = c.pendingSha && SHA.test(c.pendingSha) ? c.pendingSha : undefined;
  try {
    const result = await syncRepo(deps, { workspaceId: c.workspaceId, repoId: c.id, claimGen: c.claimGen, ...(pinned ? { sha: pinned } : {}) });
    // one statement: clear only the marker this run consumed (a push recorded
    // meanwhile survives), and a run that bailed before writing state must not
    // leave the lease behind
    const consumed = c.pendingSha === PENDING_RESYNC;
    const syncing = eq(githubRepos.syncStatus, "syncing");
    await db
      .update(githubRepos)
      .set({
        syncStatus: sql`case when ${githubRepos.syncStatus} = 'syncing' then (case when ${githubRepos.syncEnabled} then 'failed' else 'disabled' end) else ${githubRepos.syncStatus} end`,
        nextSyncAt: sql`case when ${githubRepos.syncStatus} = 'syncing' then null else ${githubRepos.nextSyncAt} end`,
        ...(consumed
          ? { pendingSha: sql`case when ${githubRepos.pendingSha} = ${PENDING_RESYNC} then null else ${githubRepos.pendingSha} end` }
          : {}),
      })
      .where(
        and(
          eq(githubRepos.id, c.id),
          eq(githubRepos.workspaceId, c.workspaceId),
          eq(githubRepos.syncClaimGen, c.claimGen),
          consumed ? or(eq(githubRepos.pendingSha, PENDING_RESYNC), syncing) : syncing,
        ),
      );
    return result.status === "ok" || result.status === "no_sources";
  } catch (err) {
    logger.error("sweep.repo_sync_failed", { repo_id: c.id, error_name: err instanceof Error ? err.name : "error" });
    try {
      await failTick(c.id, c.workspaceId, c.claimGen, deps.clock.ms());
    } catch (tickErr) {
      logger.error("sweep.repo_fail_tick_failed", { repo_id: c.id, error_name: tickErr instanceof Error ? tickErr.name : "error" });
    }
    return false;
  }
}

export interface ReconcileResult {
  checked: number;
  marked: number;
}

/**
 * Compare each eligible repo's default-branch head with its last synced
 * commit and mark stale ones pending. Repos in backoff or already pending
 * are skipped; a failed read is skipped and retried next interval.
 */
export async function reconcileHeads(deps: RepoSyncDeps, nowMs: number, workspaceId?: string): Promise<ReconcileResult> {
  const rows = await db
    .select({ repo: githubRepos, allowed: workspaces.repoSyncAllowedOwners })
    .from(githubRepos)
    .innerJoin(workspaces, eq(workspaces.id, githubRepos.workspaceId))
    .where(
      and(
        eq(githubRepos.enabled, true),
        eq(githubRepos.syncEnabled, true),
        isNull(workspaces.deletedAt),
        workspaceId ? eq(githubRepos.workspaceId, workspaceId) : undefined,
        isNull(githubRepos.pendingSha),
        isNotNull(githubRepos.installationId),
        or(isNull(githubRepos.nextSyncAt), lte(githubRepos.nextSyncAt, new Date(nowMs))),
      ),
    );
  const out: ReconcileResult = { checked: 0, marked: 0 };
  for (const { repo, allowed } of rows) {
    if (!ownerAllowed(repo.fullName, allowed) || repo.installationId === null) continue;
    out.checked++;
    try {
      const bound: BoundRepo = { fullName: repo.fullName, installationId: repo.installationId };
      const head = await deps.reads.getDefaultBranchHead({ workspaceId: repo.workspaceId }, bound);
      if (!head.ok || head.sha === repo.lastSyncedSha) continue;
      const marked = await db
        .update(githubRepos)
        .set({ pendingSha: head.sha })
        .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, repo.workspaceId), isNull(githubRepos.pendingSha)))
        .returning({ id: githubRepos.id });
      out.marked += marked.length;
    } catch (err) {
      logger.error("sweep.repo_reconcile_failed", { repo_id: repo.id, error_name: err instanceof Error ? err.name : "error" });
    }
  }
  return out;
}

export interface TickResult {
  claimed: number;
  synced: number;
  failed: number;
  reconciled: ReconcileResult | null;
}

/**
 * One sweep tick: reconcile heads when due (or when `opts.reconcile` forces
 * it), then claim and sync every due repo, optionally within one workspace.
 * Tests call this directly with fake reads.
 */
export async function runRepoSyncTick(
  deps: RepoSyncDeps,
  now: Date,
  opts: { reconcile?: boolean; workspaceId?: string } = {},
): Promise<TickResult> {
  const nowMs = now.getTime();
  const reconcile = opts.reconcile ?? nowMs - lastReconcileMs >= RECONCILE_INTERVAL_MS;
  let reconciled: ReconcileResult | null = null;
  if (reconcile) {
    reconciled = await reconcileHeads(deps, nowMs, opts.workspaceId);
    lastReconcileMs = nowMs;
  }
  const claimed = await claimDue(nowMs, opts.workspaceId);
  let synced = 0;
  for (const c of claimed) {
    if (await syncClaimed(deps, c)) synced++;
  }
  return { claimed: claimed.length, synced, failed: claimed.length - synced, reconciled };
}

/** production tick: real GitHub reads, wall clock */
export function runLiveRepoSyncTick(): Promise<TickResult> {
  liveDeps ??= defaultDeps();
  return runRepoSyncTick(liveDeps, clock.now());
}
