import { and, asc, eq, sql } from "drizzle-orm";
import {
  parsePlan,
  parseRoadmap,
  type ParsedPlan,
  type ParsedRoadmap,
  type PlanUnit,
} from "@tallyline/types";
import { db } from "../db/client.js";
import {
  events,
  githubRepos,
  issueExternalRefs,
  issues,
  projectMilestones,
  projects,
  repoPlanSources,
  teams,
} from "../db/schema.js";
import { REPO_SYNC_ACTOR } from "../lib/actor.js";
import type {
  BoundRepo,
  GithubReads,
  MergedPr,
  PlanTreeFile,
  SyncReadFailure,
  SyncWarning,
} from "./github-reads.js";
import {
  applySyncedPlan,
  parsePlanRefId,
  PHASE_LABEL_PREFIX,
  planRefId,
  planRefPrefix,
  type SyncedItem,
  type SyncedPr,
} from "./plan-import.js";
import { resolveUnitRefs, type UnitRefPlan, type UnitRefPr } from "./unit-refs.js";

// Repo sync engine (KTD1-KTD14): turns one repo at one commit into mirrored
// issues, milestones and state. Every GitHub read happens before the first
// write, so a rate limit or outage leaves Tallyline exactly as it was. The
// repo is the source of truth: nothing here writes to it.

export const MAX_BYTES_PER_REPO = 4 * 1024 * 1024;
export const MAX_ITEMS_PER_FILE = 500;
export const MAX_ITEMS_PER_REPO = 5000;
const PR_OVERLAP_MS = 60 * 60_000;
const MAX_PR_FILE_LOOKUPS = 100;
const MAX_PR_WARNINGS = 20;
const ROADMAP_PATH = "ROADMAP.md";
const ROADMAP_SCOPE = "ROADMAP";
const CLOSED = new Set(["landed", "superseded"]);

export interface RepoSyncDeps {
  reads: Pick<
    GithubReads,
    "getDefaultBranchHead" | "getPlanTree" | "getBlob" | "listMergedPrsSince" | "listPrFiles"
  >;
  clock: { ms: () => number; now: () => Date };
}

export type RepoSyncStatus = "ok" | "no_sources" | "failed" | "rate_limited";

export interface RepoSyncResult {
  status: RepoSyncStatus;
  sha: string | null;
  code: string | null;
  counts: {
    created: number;
    updated: number;
    unchanged: number;
    canceled: number;
    removed: number;
    renamed: number;
    skipped: number;
  };
  warnings: string[];
}

interface FileWork {
  file: PlanTreeFile;
  kind: "plan" | "roadmap";
  content: string;
  parsed: ParsedPlan | null;
  roadmap: ParsedRoadmap | null;
  /** content changed since the stored blob sha, so a plan_imports row is written */
  contentChanged: boolean;
}

type SourceRow = typeof repoPlanSources.$inferSelect;
type RepoRow = typeof githubRepos.$inferSelect;

const empty = (): RepoSyncResult["counts"] => ({
  created: 0,
  updated: 0,
  unchanged: 0,
  canceled: 0,
  removed: 0,
  renamed: 0,
  skipped: 0,
});

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const warnText = (w: SyncWarning) => `repo: ${w.code}: ${w.detail}`;

function failureCode(f: SyncReadFailure): string {
  return f.reason === "error" ? `github_${f.status}` : f.reason;
}

/** `2026-12-08-2104-feat-repo-roadmap-sync-plan.md` -> `RRS` */
export function slugScope(path: string): string {
  const base = (path.split("/").pop() ?? "").replace(/\.md$/i, "");
  const slug = base
    .replace(/^\d{4}-\d{2}-\d{2}(?:-\d{2,4})?-/, "")
    .replace(/^(?:feat|fix|refactor|docs|chore|perf|test|ci|build)-/i, "")
    .replace(/-plan$/i, "");
  const initials = slug
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 4)
    .toUpperCase();
  return initials || "PLAN";
}

export function frontmatterScope(markdown: string): string | null {
  const fm = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return null;
  const m = fm[1]!.match(/^scope:\s*(.+?)\s*$/m);
  const v = m ? m[1]!.replace(/^["']|["']$/g, "").trim() : "";
  return /^[A-Za-z][A-Za-z0-9]{0,11}$/.test(v) ? v.toUpperCase() : null;
}

async function priorImportScope(ws: string, repo: string, path: string): Promise<string | null> {
  const rows = await db
    .select({ title: issues.title })
    .from(issueExternalRefs)
    .innerJoin(issues, and(eq(issues.id, issueExternalRefs.issueId), eq(issues.workspaceId, ws)))
    .where(
      and(
        eq(issueExternalRefs.workspaceId, ws),
        eq(issueExternalRefs.system, "plan"),
        sql`starts_with(${issueExternalRefs.externalId}, ${planRefPrefix(repo, path)})`,
      ),
    )
    .limit(5);
  for (const r of rows) {
    const m = r.title.match(/^\[([A-Za-z][A-Za-z0-9]*)-U\d+\]/);
    if (m) return m[1]!.toUpperCase();
  }
  return null;
}

function uniqueScope(want: string, taken: Set<string>): string {
  let scope = want;
  for (let n = 2; taken.has(scope); n++) scope = `${want}${n}`;
  taken.add(scope);
  return scope;
}

/** first-sync PR window start: the oldest dated filename among open plans (KTD3) */
function windowStart(paths: string[]): string {
  const dates = paths
    .map((p) => (p.split("/").pop() ?? "").match(/^(\d{4}-\d{2}-\d{2})-/)?.[1])
    .filter((d): d is string => d !== undefined)
    .sort();
  return dates[0] ? `${dates[0]}T00:00:00.000Z` : "1970-01-01T00:00:00.000Z";
}

function describeUnit(unit: PlanUnit, scope: string, inPlan: Set<string>, repo: string, path: string): string {
  const parts: string[] = [];
  if (unit.goal) parts.push(`**Goal:** ${unit.goal}`);
  if (unit.verification) parts.push(`**Verification:** ${unit.verification}`);
  const inside = unit.dependencies.filter((d) => inPlan.has(d)).map((d) => `${scope}-${d}`);
  const outside = unit.dependencies.filter((d) => !inPlan.has(d));
  if (inside.length || outside.length) {
    parts.push(
      `Depends on: ${inside.join(", ") || "none in this plan"}` +
        (outside.length ? ` (outside this plan: ${outside.join(", ")})` : ""),
    );
  }
  parts.push(`---\nMirrored from ${repo} ${path}, unit ${unit.id}. Edit the plan, not this issue.`);
  return parts.join("\n\n").slice(0, 50_000);
}

function planItems(
  parsed: ParsedPlan,
  scope: string,
  repo: string,
  path: string,
  prsOf: (unitId: string) => SyncedPr[],
  warnings: string[],
): SyncedItem[] {
  const status = (parsed.status ?? "").trim().toLowerCase();
  const inPlan = new Set(parsed.units.map((u) => u.id));
  const items: SyncedItem[] = [];
  for (const u of parsed.units) {
    const prs = prsOf(u.id);
    const desired: SyncedItem["desired"] =
      status === "superseded"
        ? "cancel_if_open"
        : status === "landed" || u.checked || prs.length > 0
          ? "done"
          : "open";
    items.push({
      refId: planRefId(repo, path, u.id),
      kind: "unit",
      title: `[${scope}-${u.id}] ${u.title}`.slice(0, 500),
      description: describeUnit(u, scope, inPlan, repo, path),
      desired,
      labels: [],
      phaseLabel: u.phase ? `${PHASE_LABEL_PREFIX}${u.phase}`.slice(0, 80) : null,
      dependsOn: u.dependencies.filter((d) => inPlan.has(d)).map((d) => planRefId(repo, path, d)),
      fallbackKey: null,
      prs,
    });
  }
  const seen = new Set<string>();
  for (const r of parsed.requirements) {
    if (seen.has(r.id)) {
      warnings.push(`parse: duplicate requirement ${r.id} on line ${r.line} ignored`);
      continue;
    }
    seen.add(r.id);
    items.push({
      refId: planRefId(repo, path, r.id),
      kind: "requirement",
      title: `[${scope}-${r.id}] ${r.text}`.slice(0, 500),
      description: `Requirement ${r.id} of ${repo} ${path}.\n\n---\nMirrored from the plan. Edit the plan, not this issue.`,
      desired: status === "superseded" ? "cancel_if_open" : status === "landed" || r.checked ? "done" : "open",
      labels: ["requirement"],
      phaseLabel: null,
      dependsOn: [],
      fallbackKey: null,
      prs: [],
    });
  }
  return items;
}

function roadmapItems(parsed: ParsedRoadmap, repo: string): SyncedItem[] {
  const used = new Map<string, number>();
  return parsed.items.map((it) => {
    const section = norm(it.section);
    const base = `${section}/${norm(it.title)}`.slice(0, 160);
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    return {
      refId: planRefId(repo, ROADMAP_PATH, n === 1 ? base : `${base} #${n}`),
      kind: "roadmap",
      title: it.title.slice(0, 500),
      description:
        `Roadmap item from ${repo} ${ROADMAP_PATH}` +
        (it.section ? `, section "${it.section}"` : "") +
        (it.status ? `. Status: ${it.status}` : "") +
        `.\n\n---\nMirrored from the roadmap. Edit the file, not this issue.`,
      desired: it.done ? "done" : "open",
      labels: [],
      phaseLabel: null,
      dependsOn: [],
      fallbackKey: `${section}#${it.ordinal}`,
      prs: [],
    };
  });
}

const prKey = (p: { number: number; mergeSha: string | null }) => `${p.number}:${p.mergeSha ?? ""}`;
const revertedBy = (body: string) =>
  [...body.matchAll(/This reverts commit ([0-9a-f]{7,40})\b/gi)].map((m) => m[1]!.toLowerCase());

async function recordFailure(
  deps: RepoSyncDeps,
  repo: RepoRow,
  status: "failed" | "rate_limited",
  code: string,
  resetAt?: string,
): Promise<void> {
  const attempts = repo.syncAttempts + 1;
  const backoff = Math.min(2 ** attempts, 60) * 60_000;
  const next = resetAt ? new Date(resetAt) : new Date(deps.clock.ms() + backoff);
  await db
    .update(githubRepos)
    .set({ syncStatus: status, syncErrorCode: code, syncAttempts: attempts, nextSyncAt: next })
    .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, repo.workspaceId)));
}

async function ensureProject(repo: RepoRow): Promise<{ projectId: string; teamId: string } | null> {
  const ws = repo.workspaceId;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`repo-sync-project:${repo.id}`}))`);
    const [fresh] = await tx
      .select()
      .from(githubRepos)
      .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, ws)));
    if (!fresh) return null;
    let projectId = fresh.projectId;
    let projectTeam: string | null = null;
    if (projectId) {
      const [p] = await tx
        .select({ id: projects.id, teamId: projects.teamId })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.workspaceId, ws)));
      if (!p) return null;
      projectTeam = p.teamId;
    } else {
      const [p] = await tx
        .insert(projects)
        .values({ workspaceId: ws, teamId: fresh.teamId, name: fresh.fullName.split("/")[1] ?? fresh.fullName })
        .returning();
      projectId = p!.id;
      projectTeam = p!.teamId;
      await tx.update(githubRepos).set({ projectId }).where(eq(githubRepos.id, fresh.id));
    }
    let teamId = fresh.teamId ?? projectTeam;
    if (!teamId) {
      const [team] = await tx
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.workspaceId, ws))
        .orderBy(asc(teams.createdAt))
        .limit(1);
      teamId = team?.id ?? null;
    }
    return teamId ? { projectId, teamId } : null;
  });
}

/** KTD8: a removed path whose blob sha reappears under a new path is a rename */
async function movePlanSource(repo: RepoRow, row: SourceRow, newPath: string, now: Date): Promise<void> {
  const ws = repo.workspaceId;
  const oldPrefix = planRefPrefix(repo.fullName, row.path);
  const newPrefix = planRefPrefix(repo.fullName, newPath);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan-import:${ws}`}))`);
    await tx
      .delete(repoPlanSources)
      .where(
        and(
          eq(repoPlanSources.workspaceId, ws),
          eq(repoPlanSources.repoId, repo.id),
          eq(repoPlanSources.path, newPath),
        ),
      );
    await tx
      .update(repoPlanSources)
      .set({ path: newPath, updatedAt: now })
      .where(and(eq(repoPlanSources.id, row.id), eq(repoPlanSources.workspaceId, ws)));
    await tx
      .update(projectMilestones)
      .set({ sourcePath: newPath })
      .where(
        and(
          eq(projectMilestones.workspaceId, ws),
          eq(projectMilestones.sourceRepoId, repo.id),
          eq(projectMilestones.sourcePath, row.path),
        ),
      );
    await tx
      .update(issueExternalRefs)
      .set({ externalId: sql`${newPrefix} || substr(${issueExternalRefs.externalId}, ${oldPrefix.length + 1})` })
      .where(
        and(
          eq(issueExternalRefs.workspaceId, ws),
          eq(issueExternalRefs.system, "plan"),
          sql`starts_with(${issueExternalRefs.externalId}, ${oldPrefix})`,
        ),
      );
  });
}

/** KTD12: cancel open items, mark the milestone done (the archive state), set removed_at */
async function removePlanSource(repo: RepoRow, row: SourceRow, now: Date): Promise<number> {
  const ws = repo.workspaceId;
  const prefix = planRefPrefix(repo.fullName, row.path);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan-import:${ws}`}))`);
    const open = await tx
      .select({ id: issues.id, state: issues.state })
      .from(issueExternalRefs)
      .innerJoin(issues, and(eq(issues.id, issueExternalRefs.issueId), eq(issues.workspaceId, ws)))
      .where(
        and(
          eq(issueExternalRefs.workspaceId, ws),
          eq(issueExternalRefs.system, "plan"),
          sql`starts_with(${issueExternalRefs.externalId}, ${prefix})`,
        ),
      );
    let canceled = 0;
    for (const i of open) {
      if (i.state === "done" || i.state === "canceled") continue;
      await tx.update(issues).set({ state: "canceled", updatedAt: now }).where(eq(issues.id, i.id));
      await tx.insert(events).values({
        workspaceId: ws,
        entityType: "issue",
        entityId: i.id,
        action: "imported",
        actorType: REPO_SYNC_ACTOR.type,
        actorId: REPO_SYNC_ACTOR.id,
        before: { state: i.state },
        after: { state: "canceled", via: "repo_sync", reason: "plan_removed", path: row.path },
      });
      canceled++;
    }
    if (row.milestoneId) {
      await tx
        .update(projectMilestones)
        .set({ done: true })
        .where(and(eq(projectMilestones.id, row.milestoneId), eq(projectMilestones.workspaceId, ws)));
    }
    await tx
      .update(repoPlanSources)
      .set({ removedAt: now, updatedAt: now })
      .where(and(eq(repoPlanSources.id, row.id), eq(repoPlanSources.workspaceId, ws)));
    return canceled;
  });
}

async function upsertSkipped(
  repo: RepoRow,
  path: string,
  kind: "plan" | "roadmap",
  scope: string,
  blobSha: string | null,
  warnings: string[],
  now: Date,
): Promise<void> {
  await db
    .insert(repoPlanSources)
    .values({ workspaceId: repo.workspaceId, repoId: repo.id, path, kind, scope, blobSha, warnings, removedAt: null })
    .onConflictDoUpdate({
      target: [repoPlanSources.workspaceId, repoPlanSources.repoId, repoPlanSources.path],
      set: { blobSha, warnings, removedAt: null, updatedAt: now },
    });
}

interface StoredPr {
  repo: string;
  number: number;
  mergeSha: string | null;
  mergedAt: string;
}

async function loadStoredEvidence(repo: RepoRow): Promise<Map<string, Map<string, StoredPr[]>>> {
  const ws = repo.workspaceId;
  const res = await db.execute(sql`
    select p.external_id as "planRef", r.meta as meta
    from issue_external_refs p
    join issue_external_refs r
      on r.issue_id = p.issue_id and r.workspace_id = p.workspace_id
     and r.system = 'github_pr' and r.meta->>'via' = 'repo_sync'
    where p.workspace_id = ${ws} and p.system = 'plan'
      and starts_with(p.external_id, ${`${repo.fullName}:`})
  `);
  const out = new Map<string, Map<string, StoredPr[]>>();
  for (const row of res.rows as unknown as { planRef: string; meta: Record<string, unknown> | null }[]) {
    const ref = parsePlanRefId(row.planRef);
    const m = row.meta;
    if (!ref || !/^U\d+$/.test(ref.unitId) || !m) continue;
    if (typeof m.number !== "number" || typeof m.mergedAt !== "string") continue;
    const byUnit = out.get(ref.path) ?? new Map<string, StoredPr[]>();
    const list = byUnit.get(ref.unitId) ?? [];
    list.push({
      repo: typeof m.repo === "string" ? m.repo : repo.fullName,
      number: m.number,
      mergeSha: typeof m.mergeSha === "string" ? m.mergeSha : null,
      mergedAt: m.mergedAt,
    });
    byUnit.set(ref.unitId, list);
    out.set(ref.path, byUnit);
  }
  return out;
}

async function storedUnitIds(repo: RepoRow): Promise<Map<string, string[]>> {
  const rows = await db
    .select({ externalId: issueExternalRefs.externalId })
    .from(issueExternalRefs)
    .where(
      and(
        eq(issueExternalRefs.workspaceId, repo.workspaceId),
        eq(issueExternalRefs.system, "plan"),
        sql`starts_with(${issueExternalRefs.externalId}, ${`${repo.fullName}:`})`,
      ),
    );
  const out = new Map<string, string[]>();
  for (const r of rows) {
    const ref = parsePlanRefId(r.externalId);
    if (!ref || !/^U\d+$/.test(ref.unitId)) continue;
    out.set(ref.path, [...(out.get(ref.path) ?? []), ref.unitId]);
  }
  return out;
}

export async function syncRepo(
  deps: RepoSyncDeps,
  args: { workspaceId: string; repoId: string; sha?: string },
): Promise<RepoSyncResult> {
  const startedAt = deps.clock.now();
  const counts = empty();
  const result = (status: RepoSyncStatus, sha: string | null, code: string | null, warnings: string[] = []): RepoSyncResult => ({
    status,
    sha,
    code,
    counts,
    warnings,
  });

  const [repo] = await db
    .select()
    .from(githubRepos)
    .where(and(eq(githubRepos.id, args.repoId), eq(githubRepos.workspaceId, args.workspaceId)));
  if (!repo) return result("failed", null, "repo_not_found");
  if (!repo.syncEnabled) return result("failed", null, "sync_disabled");
  if (repo.installationId === null) {
    await recordFailure(deps, repo, "failed", "no_installation");
    return result("failed", null, "no_installation");
  }
  const bound: BoundRepo = { fullName: repo.fullName, installationId: repo.installationId };
  const scope = { workspaceId: repo.workspaceId };

  const fail = async (f: SyncReadFailure): Promise<RepoSyncResult> => {
    if (f.reason === "rate_limited") {
      await recordFailure(deps, repo, "rate_limited", "rate_limited", f.resetAt);
      return result("rate_limited", null, "rate_limited");
    }
    await recordFailure(deps, repo, "failed", failureCode(f));
    return result("failed", null, failureCode(f));
  };

  // ---- reads (no writes until all of them succeed) ------------------------
  const head = await deps.reads.getDefaultBranchHead(scope, bound);
  if (!head.ok) return fail(head);
  const sha = args.sha ?? head.sha;
  const tree = await deps.reads.getPlanTree(scope, bound, sha);
  if (!tree.ok) return fail(tree);

  const sourceRows = await db
    .select()
    .from(repoPlanSources)
    .where(and(eq(repoPlanSources.workspaceId, repo.workspaceId), eq(repoPlanSources.repoId, repo.id)));
  const rowByPath = new Map(sourceRows.map((r) => [r.path, r]));
  const treeByPath = new Map(tree.files.map((f) => [f.path, f]));

  const removedRows = sourceRows.filter((r) => r.removedAt === null && !treeByPath.has(r.path));
  const addedFiles = tree.files.filter((f) => {
    const row = rowByPath.get(f.path);
    return !row || row.removedAt !== null;
  });
  const renames: { row: SourceRow; to: string }[] = [];
  const claimed = new Set<string>();
  for (const row of removedRows) {
    if (row.kind !== "plan" || !row.blobSha) continue;
    const target = addedFiles.find((f) => f.blobSha === row.blobSha && !claimed.has(f.path) && f.path !== ROADMAP_PATH);
    if (target) {
      claimed.add(target.path);
      renames.push({ row, to: target.path });
    }
  }
  const renamedFrom = new Set(renames.map((r) => r.row.path));
  const renamedTo = new Map(renames.map((r) => [r.to, r.row]));
  const removals = removedRows.filter((r) => !renamedFrom.has(r.path));

  // fetch only changed blobs, within the repo byte budget
  const warnings: string[] = tree.warnings.map(warnText);
  const fileWarnings = new Map<string, string[]>();
  const noteFile = (path: string, text: string) => fileWarnings.set(path, [...(fileWarnings.get(path) ?? []), text]);
  const work = new Map<string, FileWork>();
  const skipped = new Map<string, { kind: "plan" | "roadmap"; blobSha: string | null }>();
  let bytes = 0;
  let totalItems = 0;

  const fetchFile = async (file: PlanTreeFile, kind: "plan" | "roadmap", contentChanged: boolean): Promise<SyncReadFailure | null> => {
    if (bytes + file.size > MAX_BYTES_PER_REPO) {
      noteFile(file.path, `file: skipped, the ${MAX_BYTES_PER_REPO / (1024 * 1024)} MB per-sync total would be exceeded; it is retried next sync`);
      skipped.set(file.path, { kind, blobSha: null });
      return null;
    }
    const blob = await deps.reads.getBlob(scope, bound, file.blobSha, file.size);
    if (!blob.ok) return blob;
    for (const w of blob.warnings) noteFile(file.path, `file: ${w.code}: ${w.detail}`);
    if (blob.content === null) {
      skipped.set(file.path, { kind, blobSha: file.blobSha });
      return null;
    }
    bytes += file.size;
    const parsed = kind === "plan" ? parsePlan(blob.content) : null;
    const roadmap = kind === "roadmap" ? parseRoadmap(blob.content) : null;
    const items = parsed ? parsed.units.length + parsed.requirements.length : (roadmap?.items.length ?? 0);
    if (items > MAX_ITEMS_PER_FILE) {
      noteFile(file.path, `file: ${items} items exceeds the ${MAX_ITEMS_PER_FILE} item limit; file skipped`);
      skipped.set(file.path, { kind, blobSha: file.blobSha });
      return null;
    }
    if (totalItems + items > MAX_ITEMS_PER_REPO) {
      noteFile(file.path, `file: the ${MAX_ITEMS_PER_REPO} item repo limit would be exceeded; file skipped`);
      skipped.set(file.path, { kind, blobSha: file.blobSha });
      return null;
    }
    totalItems += items;
    if (parsed) for (const p of parsed.problems) noteFile(file.path, `parse: line ${p.line}: ${p.message}`);
    if (roadmap) for (const p of roadmap.problems) noteFile(file.path, `parse: line ${p.line}: ${p.message}`);
    work.set(file.path, { file, kind, content: blob.content, parsed, roadmap, contentChanged });
    return null;
  };

  const kindOf = (path: string): "plan" | "roadmap" => (path === ROADMAP_PATH ? "roadmap" : "plan");
  for (const file of tree.files) {
    const row = renamedTo.get(file.path) ?? rowByPath.get(file.path);
    const isNew = !row || (row.removedAt !== null && !renamedTo.has(file.path));
    if (!isNew && row!.blobSha === file.blobSha) continue;
    const failure = await fetchFile(file, kindOf(file.path), true);
    if (failure) return fail(failure);
  }

  // scopes: reuse stored, then frontmatter, then a prior manual import, then the filename slug
  const takenScopes = new Set(sourceRows.map((r) => r.scope));
  const scopeOf = new Map<string, string>();
  for (const r of sourceRows) scopeOf.set(r.path, r.scope);
  for (const r of renames) scopeOf.set(r.to, r.row.scope);
  for (const [path, w] of work) {
    if (scopeOf.has(path)) continue;
    const want =
      w.kind === "roadmap"
        ? ROADMAP_SCOPE
        : (frontmatterScope(w.content) ?? (await priorImportScope(repo.workspaceId, repo.fullName, path)) ?? slugScope(path));
    scopeOf.set(path, uniqueScope(want, takenScopes));
  }
  for (const [path, s] of skipped) {
    if (!scopeOf.has(path)) scopeOf.set(path, uniqueScope(s.kind === "roadmap" ? ROADMAP_SCOPE : slugScope(path), takenScopes));
  }

  // plans the matcher sees: every live plan with a known scope and unit list
  const storedIds = await storedUnitIds(repo);
  const matcherPlans: UnitRefPlan[] = [];
  for (const file of tree.files) {
    if (file.path === ROADMAP_PATH || skipped.has(file.path)) continue;
    const w = work.get(file.path);
    const row = renamedTo.get(file.path) ?? rowByPath.get(file.path);
    const oldPath = renamedTo.get(file.path)?.path ?? file.path;
    const unitIds = w?.parsed ? w.parsed.units.map((u) => u.id) : [...new Set(storedIds.get(oldPath) ?? [])];
    const status = w?.parsed ? (w.parsed.status ?? null) : (row?.status ?? null);
    matcherPlans.push({ path: file.path, scope: scopeOf.get(file.path)!, status, unitIds });
  }

  // PR evidence (KTD3): window, bare-ref tie-break lookups, reverts
  const openPlans = matcherPlans.filter((p) => !CLOSED.has((p.status ?? "").trim().toLowerCase()));
  const prWarnings = new Map<string, string[]>();
  const repoPrWarnings: string[] = [];
  let windowPrs: MergedPr[] = [];
  let evidence: ReturnType<typeof resolveUnitRefs>["evidence"] = {};
  if (openPlans.length > 0) {
    const brandNew = openPlans.filter((p) => {
      const row = rowByPath.get(p.path);
      return !row || row.removedAt !== null;
    });
    const incremental = repo.syncedAt ? repo.syncedAt.getTime() - PR_OVERLAP_MS : null;
    const firstStart = Date.parse(windowStart((incremental === null ? openPlans : brandNew).map((p) => p.path)));
    const sinceMs = incremental === null ? firstStart : brandNew.length ? Math.min(incremental, firstStart) : incremental;
    const sinceIso = new Date(sinceMs).toISOString();
    const listed = await deps.reads.listMergedPrsSince(scope, bound, sinceIso, { defaultBranch: head.branch });
    if (!listed.ok) return fail(listed);
    for (const w of listed.warnings) warnings.push(warnText(w));
    windowPrs = [...listed.prs].sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number);
    const toRef = (p: MergedPr): UnitRefPr => ({
      number: p.number,
      title: p.title,
      body: p.body,
      mergeCommitSha: p.mergeCommitSha,
      mergedAt: p.mergedAt,
    });
    let refPrs = windowPrs.map(toRef);
    let resolved = resolveUnitRefs(refPrs, matcherPlans);
    if (resolved.needsChangedFiles.length > 0) {
      const files = new Map<number, string[]>();
      for (const n of resolved.needsChangedFiles.slice(0, MAX_PR_FILE_LOOKUPS)) {
        const pf = await deps.reads.listPrFiles(scope, bound, n);
        if (!pf.ok) return fail(pf);
        files.set(n, pf.files);
      }
      refPrs = refPrs.map((p) => (files.has(p.number) ? { ...p, changedFiles: files.get(p.number)! } : p));
      resolved = resolveUnitRefs(refPrs, matcherPlans);
    }
    evidence = resolved.evidence;
    for (const w of resolved.warnings) {
      if (w.code === "ambiguous_unit_ref") {
        const text = `pr: ambiguous_unit_ref: PR #${w.prNumber} names ${w.unit}; candidates ${(w.candidates ?? []).join(", ")}`;
        for (const c of w.candidates ?? []) prWarnings.set(c, [...(prWarnings.get(c) ?? []), text]);
      } else {
        repoPrWarnings.push(`repo: unknown_unit_ref: PR #${w.prNumber} names ${w.unit}, which no plan defines`);
      }
    }
  }
  warnings.push(...repoPrWarnings);

  // surviving evidence per plan unit = stored evidence minus reverts, plus this window's
  const stored = await loadStoredEvidence(repo);
  const revertShas = windowPrs.flatMap((p) => revertedBy(p.body));
  const finalPrs = new Map<string, Map<string, SyncedPr[]>>();
  const dirtyPaths = new Set<string>();
  for (const plan of matcherPlans) {
    const unitMap = new Map<string, SyncedPr[]>();
    const storedPath = stored.get(renamedTo.get(plan.path)?.path ?? plan.path);
    for (const unitId of plan.unitIds) {
      const prior = storedPath?.get(unitId) ?? [];
      const keep = prior.filter((p) => !(p.mergeSha && revertShas.some((s) => p.mergeSha!.toLowerCase().startsWith(s))));
      const fresh = evidence[plan.path]?.[unitId];
      const merged = new Map<number, SyncedPr>(keep.map((p) => [p.number, p]));
      if (fresh) {
        merged.set(fresh.prNumber, { repo: repo.fullName, number: fresh.prNumber, mergeSha: fresh.mergeSha, mergedAt: fresh.mergedAt });
      }
      const list = [...merged.values()].sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number);
      unitMap.set(unitId, list);
      const before = prior.map(prKey).sort().join(",");
      const after = list.map(prKey).sort().join(",");
      if (before !== after) dirtyPaths.add(plan.path);
    }
    finalPrs.set(plan.path, unitMap);
  }

  // an unchanged file whose evidence moved is re-applied from its (cached) blob
  for (const path of dirtyPaths) {
    if (work.has(path) || skipped.has(path)) continue;
    const file = treeByPath.get(path);
    if (!file) continue;
    const failure = await fetchFile(file, "plan", false);
    if (failure) return fail(failure);
  }

  // ---- writes -------------------------------------------------------------
  let applied = false;
  const holderPath = (treeByPath.has(ROADMAP_PATH) ? ROADMAP_PATH : [...treeByPath.keys()].sort()[0]) ?? null;
  const desiredWarnings = new Map<string, string[]>();
  for (const file of tree.files) {
    const path = file.path;
    const row = renamedTo.get(path) ?? rowByPath.get(path);
    const keptFile = (row?.warnings ?? []).filter((w) => w.startsWith("file:") || w.startsWith("parse:"));
    const fileLevel = work.has(path) || skipped.has(path) ? (fileWarnings.get(path) ?? []) : keptFile;
    const prLevel =
      windowPrs.length > 0
        ? (prWarnings.get(path) ?? [])
        : (row?.warnings ?? []).filter((w) => w.startsWith("pr:"));
    desiredWarnings.set(path, [...fileLevel, ...prLevel.slice(-MAX_PR_WARNINGS), ...(path === holderPath ? warnings : [])]);
  }

  try {
    for (const r of renames) {
      await movePlanSource(repo, r.row, r.to, startedAt);
      counts.renamed++;
    }
    for (const [path, s] of skipped) {
      await upsertSkipped(repo, path, s.kind, scopeOf.get(path)!, s.blobSha, desiredWarnings.get(path) ?? [], startedAt);
      counts.skipped++;
    }

    let proj: { projectId: string; teamId: string } | null = null;
    const needProject = [...work.values()].some((w) => (w.kind === "roadmap" ? (w.roadmap?.items.length ?? 0) > 0 : true));
    if (needProject) {
      proj = await ensureProject(repo);
      if (!proj) {
        await recordFailure(deps, repo, "failed", "no_project");
        return result("failed", sha, "no_project", warnings);
      }
    }
    const ctx = { workspaceId: repo.workspaceId, actor: REPO_SYNC_ACTOR, humanStaff: false };
    const tally = (r: { created: number; updated: number; unchanged: number; canceled: number }) => {
      applied = true;
      counts.created += r.created;
      counts.updated += r.updated;
      counts.unchanged += r.unchanged;
      counts.canceled += r.canceled;
    };

    for (const [path, w] of [...work.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const rowScope = scopeOf.get(path)!;
      const fileWarn = desiredWarnings.get(path) ?? [];
      if (w.kind === "roadmap") {
        const items = w.roadmap ? roadmapItems(w.roadmap, repo.fullName) : [];
        if (items.length === 0) {
          await upsertSkipped(repo, path, "roadmap", rowScope, w.file.blobSha, fileWarn, startedAt);
          continue;
        }
        tally(
          await applySyncedPlan(ctx, {
            ...proj!,
            repoId: repo.id,
            repo: repo.fullName,
            path,
            sha,
            kind: "roadmap",
            scope: rowScope,
            planTitle: "Roadmap",
            status: null,
            milestoneTitle: "Roadmap",
            adoptMilestoneByTitle: true,
            blobSha: w.file.blobSha,
            warnings: fileWarn,
            items,
            recordImport: false,
          }),
        );
        continue;
      }

      const parsed = w.parsed!;
      const itemWarn: string[] = [];
      const unitPrs = finalPrs.get(path);
      const items = planItems(parsed, rowScope, repo.fullName, path, (id) => unitPrs?.get(id) ?? [], itemWarn);
      if (items.length === 0) {
        await upsertSkipped(repo, path, "plan", rowScope, w.file.blobSha, [...fileWarn, "parse: no units or requirements found"], startedAt);
        continue;
      }
      tally(
        await applySyncedPlan(ctx, {
          ...proj!,
          repoId: repo.id,
          repo: repo.fullName,
          path,
          sha,
          kind: "plan",
          scope: rowScope,
          planTitle: parsed.title,
          status: parsed.status ?? null,
          milestoneTitle: (parsed.title ?? rowScope).slice(0, 200),
          adoptMilestoneByTitle: false,
          blobSha: w.file.blobSha,
          warnings: [...fileWarn, ...itemWarn],
          items,
          recordImport: w.contentChanged,
        }),
      );
    }

    for (const row of removals) {
      counts.canceled += await removePlanSource(repo, row, startedAt);
      counts.removed++;
    }

    // warnings on rows this run did not rewrite
    const current = await db
      .select()
      .from(repoPlanSources)
      .where(and(eq(repoPlanSources.workspaceId, repo.workspaceId), eq(repoPlanSources.repoId, repo.id)));
    for (const row of current) {
      const want = desiredWarnings.get(row.path);
      if (!want || row.removedAt !== null) continue;
      if (JSON.stringify(row.warnings) !== JSON.stringify(want)) {
        await db
          .update(repoPlanSources)
          .set({ warnings: want, updatedAt: startedAt })
          .where(and(eq(repoPlanSources.id, row.id), eq(repoPlanSources.workspaceId, repo.workspaceId)));
      }
    }

    const live = current.filter((s) => s.removedAt === null && s.milestoneId !== null);
    const status: RepoSyncStatus = live.length > 0 || applied ? "ok" : "no_sources";
    await db
      .update(githubRepos)
      .set({
        lastSyncedSha: sha,
        syncedAt: startedAt,
        syncStatus: status,
        syncErrorCode: null,
        syncAttempts: 0,
        nextSyncAt: null,
        pendingSha: sql`case when ${githubRepos.pendingSha} = ${sha} then null else ${githubRepos.pendingSha} end`,
      })
      .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, repo.workspaceId)));
    return result(status, sha, null, warnings);
  } catch (err) {
    const raw = err instanceof Error && "code" in err && typeof err.code === "string" ? err.code : "apply_failed";
    const code = /^[A-Za-z0-9_]{1,40}$/.test(raw) ? raw : "apply_failed";
    await recordFailure(deps, repo, "failed", code);
    return result("failed", sha, code, warnings);
  }
}
