import { sql } from "drizzle-orm";
import { db } from "../db/client.js";

// Merged-PR refs the repo sync wrote, joined to the plan refs of one repo.
// Shared by the sync engine (stored evidence) and the status view.

export interface MirroredPrRow {
  prRefId: string;
  planRef: string;
  issueId: string;
  meta: Record<string, unknown> | null;
}

export interface MirroredPrMeta {
  repo: string | null;
  number: number;
  mergeSha: string | null;
  mergedAt: string;
}

/** One query. `planViaSync` also requires the plan ref itself to be sync-written. */
export async function loadMirroredPrs(
  workspaceId: string,
  repoFullName: string,
  planViaSync: boolean,
): Promise<MirroredPrRow[]> {
  const planFilter = planViaSync ? sql`and p.meta->>'via' = 'repo_sync'` : sql``;
  const res = await db.execute(sql`
    select r.id as "prRefId", p.external_id as "planRef", p.issue_id as "issueId", r.meta as meta
    from issue_external_refs p
    join issue_external_refs r
      on r.issue_id = p.issue_id and r.workspace_id = p.workspace_id
     and r.system = 'github_pr' and r.meta->>'via' = 'repo_sync'
    where p.workspace_id = ${workspaceId} and p.system = 'plan'
      and starts_with(p.external_id, ${`${repoFullName}:`})
      ${planFilter}
  `);
  return res.rows as unknown as MirroredPrRow[];
}

/** The PR a stored ref describes, or null when its meta is not a merged-PR record. */
export function mirroredPrMeta(meta: Record<string, unknown> | null): MirroredPrMeta | null {
  if (!meta || typeof meta.number !== "number" || typeof meta.mergedAt !== "string") return null;
  return {
    repo: typeof meta.repo === "string" ? meta.repo : null,
    number: meta.number,
    mergeSha: typeof meta.mergeSha === "string" ? meta.mergeSha : null,
    mergedAt: meta.mergedAt,
  };
}

/** Ascending merge time, PR number as the tie-break. */
export const byMergedAt = (a: { mergedAt: string; number: number }, b: { mergedAt: string; number: number }): number =>
  Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number;
