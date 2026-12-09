import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { githubRepos, issueExternalRefs, issues } from "../db/schema.js";
import { isRepoSyncActor } from "../lib/actor.js";
import { HttpError } from "../lib/errors.js";
import type { Actor } from "./issues.js";
import { parsePlanRefId } from "./plan-ref.js";

// REPO_OWNED guard (KTD1, R12). An issue is repo-owned when it carries a `plan`
// external ref the repo sync wrote (meta.via = "repo_sync"). The sync owns its
// state, title, description and milestone; labels, assignees, comments and the
// rest stay user-owned. The guard lives here so every write path shares it.
// Ownership lasts only while the source repo (matched by full name inside the
// same workspace) is enabled and sync_enabled: turning sync off releases the
// lock, turning it back on restores it.

export type OwnedField = "state" | "title" | "description" | "milestone";

type Executor = Pick<typeof db, "select">;

export interface RepoOwnedSource {
  issueId: string;
  key: string;
  repo: string;
  path: string;
}

function sourceOf(externalId: string): { repo: string; path: string } {
  const p = parsePlanRefId(externalId);
  return p ? { repo: p.repo, path: p.path } : { repo: "", path: externalId };
}

export async function repoOwnedSources(
  executor: Executor,
  workspaceId: string,
  issueIds: string[],
): Promise<Map<string, RepoOwnedSource>> {
  const out = new Map<string, RepoOwnedSource>();
  if (issueIds.length === 0) return out;
  const rows = await executor
    .select({ issueId: issueExternalRefs.issueId, externalId: issueExternalRefs.externalId, key: issues.key })
    .from(issueExternalRefs)
    .innerJoin(issues, eq(issues.id, issueExternalRefs.issueId))
    .innerJoin(
      githubRepos,
      and(
        eq(githubRepos.workspaceId, issueExternalRefs.workspaceId),
        sql`lower(${githubRepos.fullName}) = lower(split_part(${issueExternalRefs.externalId}, ':', 1))`,
        eq(githubRepos.enabled, true),
        eq(githubRepos.syncEnabled, true),
      ),
    )
    .where(
      and(
        eq(issueExternalRefs.workspaceId, workspaceId),
        eq(issueExternalRefs.system, "plan"),
        inArray(issueExternalRefs.issueId, issueIds),
        sql`${issueExternalRefs.meta}->>'via' = 'repo_sync'`,
      ),
    );
  for (const r of rows) out.set(r.issueId, { issueId: r.issueId, key: r.key, ...sourceOf(r.externalId) });
  return out;
}

/**
 * Throws 409 REPO_OWNED when any of the issues is repo-owned and `fields`
 * names a guarded field. The repo sync actor is the only exemption.
 */
export async function assertNotRepoOwned(
  executor: Executor,
  workspaceId: string,
  issueIds: string[],
  fields: OwnedField[],
  actor: Actor,
): Promise<void> {
  if (fields.length === 0 || isRepoSyncActor(actor)) return;
  const owned = await repoOwnedSources(executor, workspaceId, issueIds);
  const first = owned.values().next().value as RepoOwnedSource | undefined;
  if (!first) return;
  throw repoOwnedError(first, fields);
}

export function repoOwnedError(first: RepoOwnedSource, fields: OwnedField[]): HttpError {
  return new HttpError(
    409,
    "REPO_OWNED",
    `issue ${first.key} is mirrored from ${first.path}${first.repo ? ` in ${first.repo}` : ""}; ${fields.join(", ")} can only change by editing that file`,
  );
}

export async function isRepoOwnedIssue(executor: Executor, workspaceId: string, issueId: string): Promise<boolean> {
  return (await repoOwnedSources(executor, workspaceId, [issueId])).size > 0;
}
