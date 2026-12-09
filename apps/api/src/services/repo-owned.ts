import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../db/client.js";
import { issueExternalRefs, issues } from "../db/schema.js";
import { isRepoSyncActor } from "../lib/actor.js";
import { HttpError } from "../lib/errors.js";
import type { Actor } from "./issues.js";

// REPO_OWNED guard (KTD1, R12). An issue is repo-owned when it carries a `plan`
// external ref the repo sync wrote (meta.via = "repo_sync"). The sync owns its
// state, title, description and milestone; labels, assignees, comments and the
// rest stay user-owned. The guard lives here so every write path shares it.

export type OwnedField = "state" | "title" | "description" | "milestone";

type Executor = Pick<typeof db, "select">;

export interface RepoOwnedSource {
  issueId: string;
  key: string;
  repo: string;
  path: string;
}

// externalId is `<repo>:<path>:<unitId>`: the repo has no colon and neither
// has the unit id, the path may
function sourceOf(externalId: string): { repo: string; path: string } {
  const first = externalId.indexOf(":");
  const last = externalId.lastIndexOf(":");
  if (first <= 0 || last <= first) return { repo: "", path: externalId };
  return { repo: externalId.slice(0, first), path: externalId.slice(first + 1, last) };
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
  throw new HttpError(
    409,
    "REPO_OWNED",
    `issue ${first.key} is mirrored from ${first.path}${first.repo ? ` in ${first.repo}` : ""}; ${fields.join(", ")} can only change by editing that file`,
  );
}

export async function isRepoOwnedIssue(executor: Executor, workspaceId: string, issueId: string): Promise<boolean> {
  return (await repoOwnedSources(executor, workspaceId, [issueId])).size > 0;
}
