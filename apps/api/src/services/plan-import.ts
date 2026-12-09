import { createHash } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  parsePlan,
  type IssueState,
  type ParsedPlan,
  type PlanEvidencePr,
  type PlanImportCandidate,
  type PlanImportDiff,
  type PlanImportRequest,
  type PlanImportUnitResult,
  type PlanUnit,
  type PlanUnitAction,
} from "@tallyline/types";
import { db } from "../db/client.js";
import {
  events,
  githubIssueLinks,
  githubRepos,
  issueExternalRefs,
  issueLabels,
  issueRelations,
  issues,
  labels,
  planImports,
  projectMilestones,
  projects,
  repoPlanSources,
  teams,
} from "../db/schema.js";
import { isRepoSyncActor } from "../lib/actor.js";
import { isPlanRefOfPath, planRefId, planRefPrefix } from "./plan-ref.js";
import { repoOwnedError, repoOwnedSources, type OwnedField } from "./repo-owned.js";
import { HttpError } from "../lib/errors.js";
import { track } from "./background.js";
import { clock } from "./clock.js";
import { insertIssueTx, type Actor, type Tx } from "./issues.js";
import { queueDeliveries } from "./outbound.js";

// Plan import (U9, KTD3-KTD7): a ce-plan markdown file becomes issues in one
// project. Pure parsing lives in @tallyline/types; this service owns matching
// (Postgres only, no model) and the all-or-nothing apply.

export const MAX_PLAN_UNITS = 200;
export const SIMILARITY_THRESHOLD = 0.85;
/** A resolution value that creates the unit instead of adopting an issue. */
export const NEW_ISSUE = "new";

type Exec = typeof db | Tx;

export interface ImportContext {
  workspaceId: string;
  actor: Actor;
  /** a human credential with owner or admin role: may import historical state */
  humanStaff: boolean;
}

export type PlanImportOutcome =
  | { kind: "ok"; diff: PlanImportDiff }
  | { kind: "stale"; diff: PlanImportDiff };

interface ExistingIssue {
  id: string;
  key: string;
  title: string;
  description: string | null;
  state: IssueState;
  projectId: string | null;
}

interface UnitPlan {
  unit: PlanUnit;
  scopedId: string;
  title: string;
  description: string;
  action: PlanUnitAction;
  matchedBy?: PlanImportUnitResult["matchedBy"];
  existing?: ExistingIssue;
  /** managed = the import wrote this issue's text and nobody has edited it since */
  managed: boolean;
  changes: string[];
  /** state to write: the new issue's state, or a forward move for an existing one */
  writeState?: IssueState;
  /** title of the phase milestone this unit's issue belongs to (U16) */
  milestone?: string;
  prs: PlanEvidencePr[];
  prRefsToAdd: PlanEvidencePr[];
  mergedAt?: Date;
  candidates?: PlanImportCandidate[];
  reason?: string;
}

interface Computed {
  units: UnitPlan[];
  milestonesCreate: string[];
  milestonesExisting: string[];
  warnings: string[];
  invalid: PlanImportUnitResult[];
}

const STATE_RANK: Partial<Record<IssueState, number>> = {
  triage: -1,
  backlog: 0,
  todo: 1,
  in_progress: 2,
  in_review: 3,
  done: 4,
};
const AGENT_SAFE_STATES: readonly IssueState[] = ["backlog", "todo"];
const HISTORICAL_STATES: readonly IssueState[] = ["in_progress", "done"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export { isPlanRefOfPath, parsePlanRefId, planRefId, planRefPrefix } from "./plan-ref.js";

/** Plan imports in one workspace run one at a time; `file` adds the per-plan-file lock. */
export async function lockPlanImport(
  tx: Pick<Tx, "execute">,
  workspaceId: string,
  file?: { repo: string; path: string },
): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`plan-import:${workspaceId}`}))`);
  if (file) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`plan-import:${workspaceId}:${file.repo}:${file.path}`}))`,
    );
  }
}

/** Cancels an open mirrored issue and audits it; false when it was already done or canceled. */
export async function cancelMirroredIssue(
  tx: Tx,
  workspaceId: string,
  issue: { id: string; state: IssueState },
  actor: Actor,
  now: Date,
  extraAfter: Record<string, unknown>,
): Promise<boolean> {
  if (issue.state === "done" || issue.state === "canceled") return false;
  await tx.update(issues).set({ state: "canceled", updatedAt: now }).where(eq(issues.id, issue.id));
  await tx.insert(events).values({
    workspaceId,
    entityType: "issue",
    entityId: issue.id,
    action: "imported",
    actorType: actor.type,
    actorId: actor.id,
    before: { state: issue.state },
    after: { state: "canceled", via: "repo_sync", ...extraAfter },
  });
  return true;
}

function refId(req: PlanImportRequest, unitId: string): string {
  return planRefId(req.plan.source.repo, req.plan.source.path, unitId);
}

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

const contentHash = (title: string, description: string | null) =>
  createHash("sha256").update(`${title}\n${description ?? ""}`).digest("hex");

const footerPrefix = (req: PlanImportRequest) =>
  `Imported from ${req.plan.source.repo} ${req.plan.source.path} @ `;

function describeUnit(req: PlanImportRequest, unit: PlanUnit, inPlan: Set<string>): string {
  const { scope, source } = req.plan;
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
  parts.push(
    `---\n${footerPrefix(req)}${source.sha.slice(0, 7)}, unit ${unit.id}.` +
      (source.url ? ` ${source.url}` : ""),
  );
  return parts.join("\n\n").slice(0, 50_000);
}

async function resolveProjectAndTeam(exec: Exec, ws: string, req: PlanImportRequest) {
  const [project] = await exec
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.workspaceId, ws),
        UUID.test(req.project) ? eq(projects.id, req.project) : eq(projects.name, req.project),
      ),
    )
    .limit(1);
  if (!project) throw new HttpError(404, "NOT_FOUND", "project not found");

  const teamFilter = req.teamKey
    ? and(eq(teams.workspaceId, ws), eq(teams.key, req.teamKey))
    : project.teamId
      ? and(eq(teams.workspaceId, ws), eq(teams.id, project.teamId))
      : eq(teams.workspaceId, ws);
  const [team] = await exec.select().from(teams).where(teamFilter).orderBy(asc(teams.createdAt)).limit(1);
  if (!team) {
    throw new HttpError(404, "NOT_FOUND", req.teamKey ? `team '${req.teamKey}' not found` : "no team in workspace");
  }
  return { project, team };
}

const NORM = (col: unknown) =>
  sql`btrim(regexp_replace(lower(regexp_replace(${col}, '^(\\[[^\\]]*\\]\\s*)+', '')), '[^a-z0-9]+', ' ', 'g'))`;

function normTitle(t: string): string {
  return t
    .replace(/^(\[[^\]]*\]\s*)+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function compute(
  exec: Exec,
  ctx: ImportContext,
  req: PlanImportRequest,
  parsed: ParsedPlan,
  projectId: string,
): Promise<Computed> {
  const ws = ctx.workspaceId;
  const { scope, source } = req.plan;
  const warnings: string[] = [];
  const evidence = req.evidence ?? {};
  const resolutions = req.resolutions ?? {};
  const inPlan = new Set(parsed.units.map((u) => u.id));
  const allowed = req.historical ? [...AGENT_SAFE_STATES, ...HISTORICAL_STATES] : AGENT_SAFE_STATES;

  for (const id of Object.keys(evidence)) {
    if (!inPlan.has(id)) warnings.push(`evidence names ${id}, which is not a unit of this plan`);
  }
  for (const k of Object.keys(resolutions)) {
    if (!parsed.units.some((u) => `${scope}-${u.id}` === k)) {
      warnings.push(`resolution ${k} does not match a unit of this plan`);
    }
  }
  if (
    !req.historical &&
    Object.values(evidence).some((e) => e.state && HISTORICAL_STATES.includes(e.state))
  ) {
    warnings.push("evidence states done and in_progress are ignored unless `historical` is true");
  }

  // layer 1: plan refs written by an earlier import
  const refIds = parsed.units.map((u) => refId(req, u.id));
  const refRows = refIds.length
    ? await exec
        .select({
          externalId: issueExternalRefs.externalId,
          contentHash: issueExternalRefs.contentHash,
          issue: issues,
        })
        .from(issueExternalRefs)
        .innerJoin(issues, eq(issues.id, issueExternalRefs.issueId))
        .where(
          and(
            eq(issueExternalRefs.workspaceId, ws),
            eq(issueExternalRefs.system, "plan"),
            eq(issues.workspaceId, ws),
            inArray(issueExternalRefs.externalId, refIds),
          ),
        )
    : [];
  const byRef = new Map(refRows.map((r) => [r.externalId, r.issue as ExistingIssue]));
  const hashByRef = new Map(refRows.map((r) => [r.externalId, r.contentHash]));

  // issues already owned by any plan unit are excluded from fuzzy matching in
  // SQL: an owned issue is never adopted by another unit, so it is no candidate

  // resolutions: existing issue by key, or NEW_ISSUE to create the unit even
  // when an unrelated issue elsewhere in the workspace looks like a match
  const resolvedKeys = [...new Set(Object.values(resolutions).filter((k) => k !== NEW_ISSUE))];
  const resolvedRows = resolvedKeys.length
    ? await exec
        .select()
        .from(issues)
        .where(and(eq(issues.workspaceId, ws), inArray(issues.key, resolvedKeys)))
    : [];
  const byKey = new Map(resolvedRows.map((r) => [r.key, r as ExistingIssue]));
  for (const [scoped, key] of Object.entries(resolutions)) {
    if (key !== NEW_ISSUE && !byKey.has(key)) {
      throw new HttpError(422, "UNKNOWN_RESOLUTION", `resolution ${scoped} names ${key}, which is not an issue in this workspace`);
    }
  }

  // layer 2 candidates: any issue whose title carries a unit-looking id
  const titled = await exec.execute(sql`
    select id, key, title, state, project_id as "projectId",
           (description is not null and position(${source.path} in description) > 0) as "mentionsSource"
    from issues
    where workspace_id = ${ws} and title ~ 'U[0-9]+'
  `);
  const titledRows = titled.rows as unknown as (Pick<ExistingIssue, "id" | "key" | "title" | "state" | "projectId"> & {
    mentionsSource: boolean;
  })[];
  // plan refs already on titled issues: an issue another source unit owns is never a title-match candidate
  const titledOwners = new Map<string, string[]>();
  if (titledRows.length > 0) {
    const ownerRows = await exec
      .select({ issueId: issueExternalRefs.issueId, externalId: issueExternalRefs.externalId })
      .from(issueExternalRefs)
      .where(
        and(
          eq(issueExternalRefs.workspaceId, ws),
          eq(issueExternalRefs.system, "plan"),
          inArray(
            issueExternalRefs.issueId,
            titledRows.map((r) => r.id),
          ),
        ),
      );
    for (const o of ownerRows) {
      const list = titledOwners.get(o.issueId);
      if (list) list.push(o.externalId);
      else titledOwners.set(o.issueId, [o.externalId]);
    }
  }

  // layer 3: github links
  const wanted = parsed.units.flatMap((u) => u.githubIssues);
  const linkRows = wanted.length
    ? await exec
        .select({
          repo: githubRepos.fullName,
          number: githubIssueLinks.ghIssueNumber,
          issue: issues,
        })
        .from(githubIssueLinks)
        .innerJoin(
          githubRepos,
          and(eq(githubRepos.id, githubIssueLinks.repoId), eq(githubRepos.workspaceId, ws)),
        )
        .innerJoin(
          issues,
          and(eq(issues.id, githubIssueLinks.issueId), eq(issues.workspaceId, ws)),
        )
        .where(
          and(
            eq(githubIssueLinks.workspaceId, ws),
            inArray(githubRepos.fullName, [...new Set(wanted.map((w) => w.repo))]),
            inArray(githubIssueLinks.ghIssueNumber, [...new Set(wanted.map((w) => w.number))]),
          ),
        )
    : [];

  const units: UnitPlan[] = [];
  for (const unit of parsed.units) {
    const scopedId = `${scope}-${unit.id}`;
    const title = `[${scopedId}] ${unit.title}`.slice(0, 500);
    const ev = evidence[unit.id];
    const prs = ev?.prs ?? [];
    const base: UnitPlan = {
      unit,
      scopedId,
      title,
      description: describeUnit(req, unit, inPlan),
      action: "create",
      managed: false,
      changes: [],
      prs,
      prRefsToAdd: [],
      ...(ev?.mergedAt ? { mergedAt: new Date(ev.mergedAt) } : {}),
    };

    let existing: ExistingIssue | undefined = byRef.get(refId(req, unit.id));
    let matchedBy: PlanImportUnitResult["matchedBy"];
    const forceNew = !existing && resolutions[scopedId] === NEW_ISSUE;
    if (existing) {
      matchedBy = "ref";
      // Only text the import itself wrote follows the plan, and only while it
      // still matches the hash stored at the last write. An adopted issue (no
      // hash) keeps its text; an edited one keeps the edit and the diff warns.
      const stored = hashByRef.get(refId(req, unit.id));
      if (stored) {
        if (contentHash(existing.title, existing.description) === stored) base.managed = true;
        else warnings.push(`${existing.key} (${scopedId}) was edited by hand since the last import; its title and description were left alone`);
      }
    } else {
      const resolved = resolutions[scopedId];
      if (resolved && resolved !== NEW_ISSUE) {
        existing = byKey.get(resolved);
        matchedBy = "resolution";
      }
    }

    if (!existing && !forceNew) {
      const scopedRe = new RegExp(`(?<![A-Za-z0-9])${scopedId}(?![0-9])`);
      const bareRe = new RegExp(`(?<![A-Za-z0-9-])${unit.id}(?![0-9])`);
      const ownRef = refId(req, unit.id);
      const adoptable = titledRows.filter((r) => (titledOwners.get(r.id) ?? []).every((x) => x === ownRef));
      const scoped = adoptable.filter((r) => scopedRe.test(r.title));
      const bare = adoptable.filter((r) => !scopedRe.test(r.title) && bareRe.test(r.title));
      const agreeing = bare.filter((r) => r.mentionsSource);
      const toCandidate = (
        r: { key: string; title: string },
        reason: PlanImportCandidate["reason"],
      ): PlanImportCandidate => ({ key: r.key, title: r.title, reason });
      if (scoped.length === 1) {
        existing = scoped[0] as unknown as ExistingIssue;
        matchedBy = "scoped_id";
      } else if (scoped.length > 1) {
        base.action = "ambiguous";
        base.reason = `${scopedId} appears in ${scoped.length} issue titles`;
        base.candidates = scoped.map((r) => toCandidate(r, "multiple_scoped_id"));
      } else if (agreeing.length === 1 && bare.length === 1) {
        existing = agreeing[0] as unknown as ExistingIssue;
        matchedBy = "bare_id";
      } else if (bare.length > 0) {
        base.action = "ambiguous";
        base.reason = `a bare ${unit.id} in a title without a plan scope; supply a resolution`;
        base.candidates = bare.map((r) => toCandidate(r, "bare_id"));
      }
    }

    if (!existing && !forceNew && base.action !== "ambiguous") {
      const link = unit.githubIssues
        .map((g) => linkRows.find((l) => l.repo === g.repo && l.number === g.number))
        .find((l) => l !== undefined);
      if (link) {
        existing = link.issue as ExistingIssue;
        matchedBy = "github_link";
      }
    }

    if (!existing && !forceNew && base.action !== "ambiguous") {
      const needle = normTitle(unit.title);
      if (needle) {
        const sim = await exec.execute(sql`
          select id, key, title, similarity(${NORM(sql.raw("title"))}, ${needle}) as score
          from issues
          where workspace_id = ${ws}
            and similarity(${NORM(sql.raw("title"))}, ${needle}) >= ${SIMILARITY_THRESHOLD}
            and not exists (
              select 1 from issue_external_refs r
              where r.issue_id = issues.id and r.system = 'plan'
            )
          order by score desc
          limit 3
        `);
        const hits = (sim.rows as unknown as { id: string; key: string; title: string; score: number }[])
;
        if (hits.length) {
          base.action = "ambiguous";
          base.reason = `similar to an existing issue title (${hits[0]!.score.toFixed(2)})`;
          base.candidates = hits.map((r) => ({
            key: r.key,
            title: r.title,
            reason: "similar_title",
            score: Number(Number(r.score).toFixed(2)),
          }));
        }
      }
    }

    // an issue another source unit already owns is never shared: this unit gets its own issue
    if (existing && matchedBy !== "ref") {
      const ownRef = refId(req, unit.id);
      const owners = await exec
        .select({ externalId: issueExternalRefs.externalId })
        .from(issueExternalRefs)
        .where(
          and(
            eq(issueExternalRefs.workspaceId, ws),
            eq(issueExternalRefs.system, "plan"),
            eq(issueExternalRefs.issueId, existing.id),
          ),
        );
      const other = owners.find((o) => o.externalId !== ownRef);
      if (other) {
        warnings.push(
          `${existing.key} is already mirrored from ${other.externalId}; ${scopedId} was given its own issue`,
        );
        existing = undefined;
        matchedBy = undefined;
      }
    }

    // desired state from evidence (forward only for an existing issue)
    const wantState = ev?.state && allowed.includes(ev.state) ? ev.state : undefined;

    if (existing) {
      base.existing = existing;
      if (matchedBy) base.matchedBy = matchedBy;
      if (base.managed) {
        if (existing.title !== title) base.changes.push("title");
        if ((existing.description ?? "") !== base.description) base.changes.push("description");
      }
      if (matchedBy !== "ref") base.changes.push("ref");
      if (existing.projectId === null) base.changes.push("project");
      else if (existing.projectId !== projectId) {
        warnings.push(`${existing.key} (${scopedId}) already belongs to another project and was not moved`);
      }
      const cur = STATE_RANK[existing.state];
      const to = wantState === undefined ? undefined : STATE_RANK[wantState];
      if (wantState && cur !== undefined && to !== undefined && to > cur) {
        base.writeState = wantState;
        base.changes.push("state");
      }
      if (prs.length) {
        const ids = prs.map((p) => `${p.repo}#${p.number}:${existing!.key}`);
        const have = await exec
          .select({ externalId: issueExternalRefs.externalId })
          .from(issueExternalRefs)
          .where(
            and(
              eq(issueExternalRefs.workspaceId, ws),
              eq(issueExternalRefs.system, "github_pr"),
              inArray(issueExternalRefs.externalId, ids),
            ),
          );
        const haveSet = new Set(have.map((h) => h.externalId));
        base.prRefsToAdd = prs.filter((p) => !haveSet.has(`${p.repo}#${p.number}:${existing!.key}`));
        if (base.prRefsToAdd.length) base.changes.push("pr_links");
      }
      base.action = base.changes.length ? "update" : "unchanged";
    } else if (base.action === "create") {
      base.writeState = wantState ?? "backlog";
      base.prRefsToAdd = prs;
    }
    units.push(base);
  }

  const claimed = new Map<string, string>();
  for (const u of units) {
    if (!u.existing) continue;
    const other = claimed.get(u.existing.id);
    if (other) {
      throw new HttpError(422, "DUPLICATE_MATCH", `${other} and ${u.scopedId} both match ${u.existing.key}; resolve one of them to a different issue`);
    }
    claimed.set(u.existing.id, u.scopedId);
  }

  // phases become milestones
  const phaseNames = [
    ...new Set(
      parsed.phases
        .filter((p) => p.unitIds.some((id) => inPlan.has(id)) || parsed.units.some((u) => u.phase === p.name))
        .map((p) => p.name),
    ),
  ];
  const have = phaseNames.length
    ? await exec
        .select({ title: projectMilestones.title })
        .from(projectMilestones)
        .where(and(eq(projectMilestones.projectId, projectId), inArray(projectMilestones.title, phaseNames)))
    : [];
  const haveSet = new Set(have.map((h) => h.title));

  // milestone membership (U16): a unit's issue joins its phase's milestone.
  // An existing issue is moved only when the import owns it (unedited text) or
  // it has no milestone yet, so a hand-set milestone survives a re-import.
  const phaseSet = new Set(phaseNames);
  const haveId = new Map(
    (phaseNames.length
      ? await exec
          .select({ id: projectMilestones.id, title: projectMilestones.title })
          .from(projectMilestones)
          .where(and(eq(projectMilestones.projectId, projectId), inArray(projectMilestones.title, phaseNames)))
      : []
    ).map((m) => [m.title, m.id]),
  );
  const existingIds = units.flatMap((u) => (u.existing ? [u.existing.id] : []));
  const current = new Map(
    (existingIds.length
      ? await exec
          .select({ id: issues.id, milestoneId: issues.milestoneId })
          .from(issues)
          .where(inArray(issues.id, existingIds))
      : []
    ).map((r) => [r.id, r.milestoneId]),
  );
  for (const u of units) {
    const phase = u.unit.phase;
    if (!phase || !phaseSet.has(phase)) continue;
    u.milestone = phase;
    const e = u.existing;
    if (!e || (u.action !== "update" && u.action !== "unchanged")) continue;
    if (e.projectId !== null && e.projectId !== projectId) continue;
    const cur = current.get(e.id) ?? null;
    const target = haveId.get(phase);
    if ((target === undefined || cur !== target) && (cur === null || u.managed)) {
      u.changes.push("milestone");
      u.action = "update";
    }
  }

  const invalid: PlanImportUnitResult[] = parsed.problems.map((p) => ({
    unitId: p.unitId,
    scopedId: `${scope}-${p.unitId}`,
    title: "",
    action: "invalid" as const,
    reason: `line ${p.line}: ${p.message}`,
  }));

  return {
    units,
    milestonesCreate: phaseNames.filter((n) => !haveSet.has(n)),
    milestonesExisting: phaseNames.filter((n) => haveSet.has(n)),
    warnings,
    invalid,
  };
}

function toDiff(
  mode: "dry_run" | "apply",
  c: Computed,
  hash: string,
  applied?: PlanImportDiff["applied"],
): PlanImportDiff {
  const units: PlanImportUnitResult[] = [
    ...c.units.map((u) => ({
      unitId: u.unit.id,
      scopedId: u.scopedId,
      title: u.title,
      action: u.action,
      ...(u.existing ? { issueKey: u.existing.key } : {}),
      ...(u.matchedBy ? { matchedBy: u.matchedBy } : {}),
      ...(u.changes.length ? { changes: u.changes } : {}),
      ...(u.writeState ? { state: u.writeState } : {}),
      ...(u.candidates ? { candidates: u.candidates } : {}),
      ...(u.reason ? { reason: u.reason } : {}),
    })),
    ...c.invalid,
  ];
  const counts: Record<PlanUnitAction, number> = { create: 0, update: 0, unchanged: 0, ambiguous: 0, invalid: 0 };
  for (const u of units) counts[u.action]++;
  return {
    mode,
    diffHash: hash,
    counts,
    units,
    milestones: { create: c.milestonesCreate, existing: c.milestonesExisting },
    warnings: c.warnings,
    ...(applied ? { applied } : {}),
  };
}

// covers the input and the computed per-unit action set, so a change in the
// plan, the evidence, the resolutions or the workspace all change the hash
function hashOf(
  req: PlanImportRequest,
  ids: { projectId: string; teamId: string },
  c: Computed,
): string {
  return createHash("sha256")
    .update(
      stable({
        ids,
        scope: req.plan.scope,
        source: req.plan.source,
        markdown: req.plan.markdown,
        evidence: req.evidence ?? {},
        historical: req.historical ?? false,
        resolutions: req.resolutions ?? {},
        actions: [
          ...c.units.map((u) => ({
            id: u.unit.id,
            action: u.action,
            key: u.existing?.key ?? null,
            changes: u.changes,
            state: u.writeState ?? null,
            milestone: u.milestone ?? null,
            candidates: u.candidates?.map((x) => x.key) ?? [],
          })),
          ...c.invalid.map((u) => ({ id: u.unitId, action: u.action })),
        ],
        milestones: c.milestonesCreate,
      }),
    )
    .digest("hex");
}

/**
 * U19: an in-plan "Depends on: U2" means U2 blocks this unit, so write a
 * `blocks` edge from U2's issue to this one. Idempotent (re-runs add only
 * what is missing), never creates a cycle (an edge that would close one is
 * skipped, matching the relations route), and logs `relation_created` per
 * new edge. Returns how many edges were added.
 */
async function writeDependencyEdges(
  tx: Exec,
  ctx: ImportContext,
  units: { id: string; dependencies: string[] }[],
  issueOfUnit: Map<string, string>,
): Promise<number> {
  const wanted: { source: string; target: string }[] = [];
  for (const u of units) {
    const target = issueOfUnit.get(u.id);
    if (!target) continue;
    for (const dep of u.dependencies) {
      const source = issueOfUnit.get(dep);
      if (source && source !== target) wanted.push({ source, target });
    }
  }
  if (wanted.length === 0) return 0;

  const existing = await tx
    .select({ sourceIssueId: issueRelations.sourceIssueId, targetIssueId: issueRelations.targetIssueId })
    .from(issueRelations)
    .where(and(eq(issueRelations.workspaceId, ctx.workspaceId), eq(issueRelations.relationType, "blocks")));
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    const set = adj.get(a) ?? new Set<string>();
    set.add(b);
    adj.set(a, set);
  };
  for (const e of existing) link(e.sourceIssueId, e.targetIssueId);
  const reaches = (from: string, to: string) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift()!;
      if (cur === to) return true;
      for (const next of adj.get(cur) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  };

  let added = 0;
  for (const { source, target } of wanted) {
    if (adj.get(source)?.has(target)) continue;
    if (reaches(target, source)) continue; // would close a cycle
    const [row] = await tx
      .insert(issueRelations)
      .values({ workspaceId: ctx.workspaceId, sourceIssueId: source, targetIssueId: target, relationType: "blocks" })
      .onConflictDoNothing()
      .returning();
    link(source, target);
    if (!row) continue;
    added++;
    await tx.insert(events).values({
      workspaceId: ctx.workspaceId,
      entityType: "issue",
      entityId: source,
      action: "relation_created",
      actorType: ctx.actor.type,
      actorId: ctx.actor.id,
      after: { relationId: row.id, targetIssueId: target, relationType: "blocks", via: "plan_import" },
    });
  }
  return added;
}

export async function importPlan(ctx: ImportContext, req: PlanImportRequest): Promise<PlanImportOutcome> {
  const mode = req.mode ?? "dry_run";
  const parsed = parsePlan(req.plan.markdown);
  if (parsed.units.length === 0 && parsed.problems.length === 0) {
    throw new HttpError(422, "NO_UNITS", "no `### U<N>. title` units found in the plan");
  }
  if (parsed.units.length + parsed.problems.length > MAX_PLAN_UNITS) {
    throw new HttpError(
      422,
      "PLAN_TOO_LARGE",
      `plan has more than ${MAX_PLAN_UNITS} units; split it before importing`,
    );
  }

  // Historical state is a human owner/admin decision (KTD6). Checked before
  // any read so a refused call has no side effects, whatever `historical` says.
  const wantsHistory =
    req.historical === true ||
    Object.values(req.evidence ?? {}).some(
      (e) => (e.state && HISTORICAL_STATES.includes(e.state)) || e.prs?.length || e.mergedAt,
    );
  if (wantsHistory && !ctx.humanStaff) {
    throw new HttpError(
      403,
      "FORBIDDEN_HISTORICAL",
      "importing done or in-progress state requires a human owner or admin credential",
    );
  }

  const nowMs = clock.ms();
  for (const [id, e] of Object.entries(req.evidence ?? {})) {
    if (e.mergedAt && Date.parse(e.mergedAt) > nowMs) {
      throw new HttpError(422, "INVALID_EVIDENCE", `evidence for ${id} has a mergedAt in the future`);
    }
  }

  const { project, team } = await resolveProjectAndTeam(db, ctx.workspaceId, req);
  const ids = { projectId: project.id, teamId: team.id };

  if (mode === "dry_run") {
    const c = await compute(db, ctx, req, parsed, project.id);
    return { kind: "ok", diff: toDiff("dry_run", c, hashOf(req, ids, c)) };
  }
  if (!req.diffHash) {
    throw new HttpError(400, "DIFF_HASH_REQUIRED", "apply needs the diffHash from a reviewed dry run");
  }

  const result = await db.transaction(async (tx) => {
    // Imports in one workspace run one at a time (matching reads what other
    // imports write), and one apply per plan file; the diff is recomputed
    // under the locks.
    await lockPlanImport(tx, ctx.workspaceId, req.plan.source);
    const c = await compute(tx, ctx, req, parsed, project.id);
    const hash = hashOf(req, ids, c);
    if (hash !== req.diffHash) return { kind: "stale" as const, diff: toDiff("dry_run", c, hash) };

    // repo-owned issues (KTD1) are never overwritten by a manual import
    const guardedUnits: { id: string; fields: OwnedField[] }[] = [];
    for (const u of c.units) {
      if (u.action !== "update" || !u.existing) continue;
      const guarded: OwnedField[] = [];
      if (u.changes.includes("title")) guarded.push("title");
      if (u.changes.includes("description")) guarded.push("description");
      if (u.changes.includes("milestone")) guarded.push("milestone");
      if (u.changes.includes("state") && u.writeState) guarded.push("state");
      if (guarded.length > 0) guardedUnits.push({ id: u.existing.id, fields: guarded });
    }
    if (guardedUnits.length > 0 && !isRepoSyncActor(ctx.actor)) {
      const owned = await repoOwnedSources(tx, ctx.workspaceId, guardedUnits.map((g) => g.id));
      for (const g of guardedUnits) {
        const src = owned.get(g.id);
        if (src) throw repoOwnedError(src, g.fields);
      }
    }

    const applied: NonNullable<PlanImportDiff["applied"]> = { created: [], updated: [] };
    const createdForHooks: { id: string; key: string; title: string; state: IssueState }[] = [];
    const issueOfUnit = new Map<string, string>();
    const now = clock.now();

    for (const title of c.milestonesCreate) {
      await tx
        .insert(projectMilestones)
        .values({ workspaceId: ctx.workspaceId, projectId: project.id, title })
        .onConflictDoNothing();
    }

    const milestoneIds = new Map(
      (
        await tx
          .select({ id: projectMilestones.id, title: projectMilestones.title })
          .from(projectMilestones)
          .where(eq(projectMilestones.projectId, project.id))
      ).map((m) => [m.title, m.id]),
    );
    const milestoneOf = (u: UnitPlan) => (u.milestone ? (milestoneIds.get(u.milestone) ?? null) : null);

    const planRef = async (u: UnitPlan, issueId: string, hash: string | null) => {
      await tx
        .insert(issueExternalRefs)
        .values({
          workspaceId: ctx.workspaceId,
          issueId,
          system: "plan",
          externalId: refId(req, u.unit.id),
          url: req.plan.source.url ?? null,
          contentHash: hash,
        })
        .onConflictDoNothing();
    };
    const prRefs = async (u: UnitPlan, issueId: string, key: string) => {
      for (const p of u.prRefsToAdd) {
        await tx
          .insert(issueExternalRefs)
          .values({
            workspaceId: ctx.workspaceId,
            issueId,
            system: "github_pr",
            externalId: `${p.repo}#${p.number}:${key}`,
            url: `https://github.com/${p.repo}/pull/${p.number}`,
          })
          .onConflictDoNothing();
      }
    };
    const evidenceAfter = (u: UnitPlan) => ({
      ...(u.prs.length ? { prs: u.prs.map((p) => ({ repo: p.repo, number: p.number })) } : {}),
      ...(u.mergedAt ? { mergedAt: u.mergedAt.toISOString() } : {}),
    });

    for (const u of c.units) {
      if (u.action === "create") {
        const state = u.writeState ?? "backlog";
        const historical = HISTORICAL_STATES.includes(state) || u.prs.length > 0;
        const issue = await insertIssueTx(tx, {
          workspaceId: ctx.workspaceId,
          teamId: team.id,
          title: u.title,
          description: u.description,
          source: "api",
          creator: ctx.actor,
          state,
          projectId: project.id,
          milestoneId: milestoneOf(u),
          event: {
            action: historical ? "imported" : "created",
            after: (key) => ({
              key,
              title: u.title,
              state,
              plan: { scope: req.plan.scope, unit: u.unit.id, repo: req.plan.source.repo, path: req.plan.source.path, sha: req.plan.source.sha },
              ...evidenceAfter(u),
            }),
            ...(historical && u.mergedAt && state === "done" ? { createdAt: u.mergedAt } : {}),
          },
        });
        await planRef(u, issue.id, contentHash(issue.title, issue.description));
        await prRefs(u, issue.id, issue.key);
        applied.created.push({ unitId: u.unit.id, key: issue.key });
        issueOfUnit.set(u.unit.id, issue.id);
        createdForHooks.push({ id: issue.id, key: issue.key, title: issue.title, state: issue.state });
      } else if (u.action === "unchanged" && u.existing) {
        issueOfUnit.set(u.unit.id, u.existing.id);
      } else if (u.action === "update" && u.existing) {
        const e = u.existing;
        issueOfUnit.set(u.unit.id, e.id);
        const set: Partial<typeof issues.$inferInsert> = {};
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        if (u.changes.includes("title")) {
          set.title = u.title;
          before.title = e.title;
          after.title = u.title;
        }
        if (u.changes.includes("description")) set.description = u.description;
        if (u.changes.includes("project")) {
          set.projectId = project.id;
          before.projectId = e.projectId;
          after.projectId = project.id;
        }
        if (u.changes.includes("milestone")) {
          set.milestoneId = milestoneOf(u);
          after.milestone = u.milestone;
        }
        if (u.changes.includes("state") && u.writeState) {
          set.state = u.writeState;
          before.state = e.state;
          after.state = u.writeState;
        }
        if (Object.keys(set).length) {
          set.updatedAt = now;
          await tx.update(issues).set(set).where(eq(issues.id, e.id));
        }
        if (u.changes.includes("ref")) await planRef(u, e.id, null);
        if (set.title !== undefined || set.description !== undefined) {
          await tx
            .update(issueExternalRefs)
            .set({ contentHash: contentHash(set.title ?? e.title, set.description ?? e.description) })
            .where(
              and(
                eq(issueExternalRefs.workspaceId, ctx.workspaceId),
                eq(issueExternalRefs.system, "plan"),
                eq(issueExternalRefs.externalId, refId(req, u.unit.id)),
              ),
            );
        }
        await prRefs(u, e.id, e.key);
        await tx.insert(events).values({
          workspaceId: ctx.workspaceId,
          entityType: "issue",
          entityId: e.id,
          action: "imported",
          actorType: ctx.actor.type,
          actorId: ctx.actor.id,
          before,
          after: {
            ...after,
            changes: u.changes,
            plan: { scope: req.plan.scope, unit: u.unit.id, repo: req.plan.source.repo, path: req.plan.source.path, sha: req.plan.source.sha },
            ...evidenceAfter(u),
          },
          ...(u.writeState === "done" && u.mergedAt ? { createdAt: u.mergedAt } : {}),
        });
        applied.updated.push({ unitId: u.unit.id, key: e.key });
      }
    }
    applied.blocksAdded = await writeDependencyEdges(tx, ctx, c.units.map((u) => u.unit), issueOfUnit);
    await tx.insert(planImports).values({
      workspaceId: ctx.workspaceId,
      projectId: project.id,
      repo: req.plan.source.repo,
      path: req.plan.source.path,
      sha: req.plan.source.sha,
      title: parsed.title,
      units: parsed.units.map((u) => ({ id: u.id, title: u.title, phase: u.phase })),
      importedAt: now,
    });
    return { kind: "ok" as const, diff: toDiff("apply", c, hash, applied), createdForHooks };
  });

  if (result.kind === "stale") return result;
  for (const i of result.createdForHooks) {
    track(
      queueDeliveries({
        workspaceId: ctx.workspaceId,
        entityType: "issue",
        entityId: i.id,
        action: "created",
        actorType: ctx.actor.type,
        actorId: ctx.actor.id,
        after: { key: i.key, title: i.title, state: i.state },
        issueKey: i.key,
      }),
    );
  }
  return { kind: "ok", diff: result.diff };
}

// ---------------------------------------------------------------------------
// Repo sync entry point (KTD6, KTD10). The sync worker has already derived
// every item's desired state from the repo, so this applies it directly: no
// dry-run hash gate, no fuzzy matching (identity is the plan ref), title and
// description overwritten regardless of the stored content hash, and state
// allowed to move backward. Only the in-process REPO_SYNC_ACTOR may call it.

export interface SyncedPr {
  repo: string;
  number: number;
  mergeSha: string | null;
  mergedAt: string;
}

/** done: close; open: reopen a done or canceled issue, else leave; cancel_if_open: cancel unless done */
export type SyncedDesired = "done" | "open" | "cancel_if_open";

export interface SyncedItem {
  /** external id: `repo:path:U3`, `repo:path:R2`, `repo:ROADMAP.md:<section>/<title>` */
  refId: string;
  kind: "unit" | "requirement" | "roadmap";
  title: string;
  description: string;
  desired: SyncedDesired;
  labels: string[];
  /** label naming the unit's phase; other `phase:` labels on the issue are removed */
  phaseLabel: string | null;
  /** refIds of items this one depends on */
  dependsOn: string[];
  /** stable position key used to keep identity when a roadmap title changes in place */
  fallbackKey: string | null;
  /** full surviving PR evidence for the item (units only) */
  prs: SyncedPr[];
}

export interface SyncedPlanInput {
  projectId: string;
  teamId: string;
  repoId: string;
  repo: string;
  path: string;
  sha: string;
  kind: "plan" | "roadmap";
  scope: string;
  planTitle: string | null;
  status: string | null;
  milestoneTitle: string;
  /** adopt a hand-made milestone with the same title (the shared `Roadmap` one) */
  adoptMilestoneByTitle: boolean;
  blobSha: string;
  warnings: string[];
  items: SyncedItem[];
  /** write a plan_imports row (the file content changed) */
  recordImport: boolean;
  /** the claim generation this run holds; checked inside the apply transaction */
  claimGen?: number;
}

/** The run lost its claim (reclaimed, or sync disabled or re-enabled): it must write nothing more. */
export class StaleClaimError extends Error {
  constructor() {
    super("repo sync claim is no longer current");
    this.name = "StaleClaimError";
  }
}

/**
 * Inside a write transaction: share-lock the repo row and require the run's
 * generation to still be current and sync to still be enabled. A concurrent
 * disable or reclaim waits for the lock, so a stale worker never writes after it.
 */
export async function assertClaimCurrent(tx: Tx, workspaceId: string, repoId: string, claimGen: number | undefined): Promise<void> {
  if (claimGen === undefined) return;
  const [row] = await tx
    .select({ gen: githubRepos.syncClaimGen, enabled: githubRepos.syncEnabled })
    .from(githubRepos)
    .where(and(eq(githubRepos.id, repoId), eq(githubRepos.workspaceId, workspaceId)))
    .for("share");
  if (!row || !row.enabled || row.gen !== claimGen) throw new StaleClaimError();
}

export interface SyncedPlanResult {
  milestoneId: string;
  created: number;
  updated: number;
  unchanged: number;
  canceled: number;
}

/** Sync PR evidence has its own ref system so it never shares an identity with ordinary `github_pr` links. */
export const SYNC_PR_SYSTEM = "plan_pr";

export const PHASE_LABEL_PREFIX = "phase: ";
const LABEL_COLOR = "#6b7280";

const samePrs = (a: unknown, b: SyncedPr) => {
  const m = (a ?? {}) as Record<string, unknown>;
  return m.via === "repo_sync" && (m.mergeSha ?? null) === b.mergeSha && m.mergedAt === b.mergedAt;
};

export async function applySyncedPlan(
  ctx: ImportContext,
  input: SyncedPlanInput,
): Promise<SyncedPlanResult> {
  if (!isRepoSyncActor(ctx.actor)) {
    throw new HttpError(403, "FORBIDDEN_ACTOR", "only the repo sync worker may apply a synced plan");
  }
  const ws = ctx.workspaceId;
  const { repo, path } = input;
  const prefix = planRefPrefix(repo, path);

  const result = await db.transaction(async (tx) => {
    await lockPlanImport(tx, ws, { repo, path });
    await assertClaimCurrent(tx, ws, input.repoId, input.claimGen);

    // the project and repo must belong to this workspace
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, input.projectId), eq(projects.workspaceId, ws)));
    const [repoRow] = await tx
      .select({ id: githubRepos.id })
      .from(githubRepos)
      .where(and(eq(githubRepos.id, input.repoId), eq(githubRepos.workspaceId, ws)));
    if (!project || !repoRow) throw new HttpError(404, "NOT_FOUND", "project or repo not found");

    // milestone: found by source, renamed when the plan title changes
    const titleTaken = async (title: string, exceptId: string | null) => {
      const rows = await tx
        .select({ id: projectMilestones.id })
        .from(projectMilestones)
        .where(and(eq(projectMilestones.projectId, input.projectId), eq(projectMilestones.title, title)));
      return rows.some((r) => r.id !== exceptId);
    };
    let [milestone] = await tx
      .select()
      .from(projectMilestones)
      .where(
        and(
          eq(projectMilestones.projectId, input.projectId),
          eq(projectMilestones.workspaceId, ws),
          eq(projectMilestones.sourceRepoId, input.repoId),
          eq(projectMilestones.sourcePath, path),
        ),
      );
    if (!milestone && input.adoptMilestoneByTitle) {
      const [hand] = await tx
        .select()
        .from(projectMilestones)
        .where(
          and(
            eq(projectMilestones.projectId, input.projectId),
            eq(projectMilestones.workspaceId, ws),
            eq(projectMilestones.title, input.milestoneTitle),
            sql`${projectMilestones.sourcePath} is null`,
          ),
        );
      if (hand) {
        [milestone] = await tx
          .update(projectMilestones)
          .set({ sourceRepoId: input.repoId, sourcePath: path })
          .where(eq(projectMilestones.id, hand.id))
          .returning();
      }
    }
    let wantTitle = input.milestoneTitle;
    if (await titleTaken(wantTitle, milestone?.id ?? null)) {
      const suffix = ` (${input.scope})`;
      wantTitle = `${input.milestoneTitle.slice(0, Math.max(0, 200 - suffix.length))}${suffix}`;
      for (let n = 2; await titleTaken(wantTitle, milestone?.id ?? null); n++) {
        const numbered = ` (${input.scope} ${n})`;
        wantTitle = `${input.milestoneTitle.slice(0, Math.max(0, 200 - numbered.length))}${numbered}`;
      }
    }
    if (!milestone) {
      [milestone] = await tx
        .insert(projectMilestones)
        .values({
          workspaceId: ws,
          projectId: input.projectId,
          title: wantTitle,
          sourceRepoId: input.repoId,
          sourcePath: path,
        })
        .returning();
    } else if (milestone.title !== wantTitle || milestone.done) {
      [milestone] = await tx
        .update(projectMilestones)
        .set({ title: wantTitle, done: false })
        .where(eq(projectMilestones.id, milestone.id))
        .returning();
    }
    const milestoneId = milestone!.id;

    // existing mirrored issues of this file, matched by plan ref only
    const allRefRows = await tx
      .select({
        refId: issueExternalRefs.id,
        externalId: issueExternalRefs.externalId,
        meta: issueExternalRefs.meta,
        issue: issues,
      })
      .from(issueExternalRefs)
      .innerJoin(issues, and(eq(issues.id, issueExternalRefs.issueId), eq(issues.workspaceId, ws)))
      .where(
        and(
          eq(issueExternalRefs.workspaceId, ws),
          eq(issueExternalRefs.system, "plan"),
          sql`starts_with(${issueExternalRefs.externalId}, ${prefix})`,
        ),
      );
    const refRows = allRefRows.filter((r) => isPlanRefOfPath(r.externalId, repo, path));
    const refByExternal = new Map(refRows.map((r) => [r.externalId, r]));
    const wanted = new Set(input.items.map((i) => i.refId));
    const orphans = refRows.filter((r) => !wanted.has(r.externalId));
    const adoptable = new Map<string, (typeof refRows)[number]>();
    for (const o of orphans) {
      const fk = (o.meta as { fallbackKey?: string } | null)?.fallbackKey;
      if (fk && !adoptable.has(fk)) adoptable.set(fk, o);
    }

    const issueIds = refRows.map((r) => r.issue.id);
    const prRows = issueIds.length
      ? await tx
          .select()
          .from(issueExternalRefs)
          .where(
            and(
              eq(issueExternalRefs.workspaceId, ws),
              eq(issueExternalRefs.system, SYNC_PR_SYSTEM),
              inArray(issueExternalRefs.issueId, issueIds),
            ),
          )
      : [];
    const labelRows = issueIds.length
      ? await tx
          .select({ issueId: issueLabels.issueId, labelId: labels.id, name: labels.name })
          .from(issueLabels)
          .innerJoin(labels, and(eq(labels.id, issueLabels.labelId), eq(labels.workspaceId, ws)))
          .where(inArray(issueLabels.issueId, issueIds))
      : [];

    const prsByIssue = new Map<string, (typeof prRows)[number][]>();
    for (const r of prRows) prsByIssue.set(r.issueId, [...(prsByIssue.get(r.issueId) ?? []), r]);
    const labelsByIssue = new Map<string, (typeof labelRows)[number][]>();
    for (const l of labelRows) labelsByIssue.set(l.issueId, [...(labelsByIssue.get(l.issueId) ?? []), l]);

    const labelIds = new Map<string, string>();
    const labelId = async (name: string) => {
      const hit = labelIds.get(name);
      if (hit) return hit;
      const [found] = await tx
        .select({ id: labels.id })
        .from(labels)
        .where(and(eq(labels.workspaceId, ws), eq(labels.name, name)))
        .orderBy(asc(labels.createdAt))
        .limit(1);
      const id =
        found?.id ??
        (await tx.insert(labels).values({ workspaceId: ws, name, color: LABEL_COLOR }).returning({ id: labels.id }))[0]!
          .id;
      labelIds.set(name, id);
      return id;
    };

    const now = clock.now();
    const source = { repo, path, sha: input.sha, scope: input.scope };
    const adoptedRefIds = new Set<string>();
    const issueOfRef = new Map<string, string>();
    const createdForHooks: { id: string; key: string; title: string; state: IssueState }[] = [];
    let created = 0;
    let updated = 0;
    let unchanged = 0;
    let canceled = 0;

    const nextState = (cur: IssueState | null, want: SyncedDesired): IssueState => {
      if (want === "done") return "done";
      if (want === "cancel_if_open") return cur === "done" || cur === "canceled" ? cur : "canceled";
      if (cur === null) return "backlog";
      return cur === "done" || cur === "canceled" ? "backlog" : cur;
    };

    for (const item of input.items) {
      let hit = refByExternal.get(item.refId);
      let adopted = false;
      if (!hit && item.fallbackKey) {
        const o = adoptable.get(item.fallbackKey);
        if (o) {
          hit = o;
          adopted = true;
          adoptedRefIds.add(o.refId);
          adoptable.delete(item.fallbackKey);
        }
      }
      const meta = { via: "repo_sync", ...(item.fallbackKey ? { fallbackKey: item.fallbackKey } : {}) };
      const wantedLabels = [...item.labels, ...(item.phaseLabel ? [item.phaseLabel] : [])];

      let issueId: string;
      let issueKey: string;
      if (!hit) {
        const state = nextState(null, item.desired);
        const issue = await insertIssueTx(tx, {
          workspaceId: ws,
          teamId: input.teamId,
          title: item.title,
          description: item.description,
          source: "api",
          creator: ctx.actor,
          state,
          projectId: input.projectId,
          milestoneId,
          event: {
            action: "imported",
            after: (key) => ({ key, title: item.title, state, via: "repo_sync", plan: { ...source, ref: item.refId } }),
          },
        });
        await tx.insert(issueExternalRefs).values({
          workspaceId: ws,
          issueId: issue.id,
          system: "plan",
          externalId: item.refId,
          url: null,
          contentHash: contentHash(issue.title, issue.description),
          meta,
        });
        issueId = issue.id;
        issueKey = issue.key;
        created++;
        createdForHooks.push({ id: issue.id, key: issue.key, title: issue.title, state: issue.state });
      } else {
        const e = hit.issue;
        issueId = e.id;
        issueKey = e.key;
        const state = nextState(e.state, item.desired);
        const set: Partial<typeof issues.$inferInsert> = {};
        const before: Record<string, unknown> = {};
        const after: Record<string, unknown> = {};
        if (e.title !== item.title) {
          set.title = item.title;
          before.title = e.title;
          after.title = item.title;
        }
        if ((e.description ?? "") !== item.description) set.description = item.description;
        if (e.state !== state) {
          set.state = state;
          before.state = e.state;
          after.state = state;
        }
        if (e.milestoneId !== milestoneId) set.milestoneId = milestoneId;
        if (e.projectId !== input.projectId) {
          set.projectId = input.projectId;
          before.projectId = e.projectId;
          after.projectId = input.projectId;
        }
        const prior = (hit.meta ?? {}) as { via?: string; fallbackKey?: string };
        const metaChanged = prior.via !== "repo_sync" || (prior.fallbackKey ?? null) !== (item.fallbackKey ?? null);
        const touched = Object.keys(set).length > 0;
        if (touched) {
          set.updatedAt = now;
          await tx.update(issues).set(set).where(eq(issues.id, e.id));
        }
        if (touched || metaChanged || adopted) {
          await tx
            .update(issueExternalRefs)
            .set({
              ...(adopted ? { externalId: item.refId } : {}),
              contentHash: contentHash(set.title ?? e.title, set.description ?? e.description),
              meta,
            })
            .where(eq(issueExternalRefs.id, hit.refId));
        }
        if (touched) {
          await tx.insert(events).values({
            workspaceId: ws,
            entityType: "issue",
            entityId: e.id,
            action: "imported",
            actorType: ctx.actor.type,
            actorId: ctx.actor.id,
            before,
            after: { ...after, via: "repo_sync", plan: { ...source, ref: item.refId } },
          });
          updated++;
        } else if (metaChanged || adopted) {
          updated++;
        } else {
          unchanged++;
        }
      }
      issueOfRef.set(item.refId, issueId);

      // PR evidence: add what is missing, drop sync-owned refs the evidence no longer supports
      if (item.kind === "unit") {
        const have = prsByIssue.get(issueId) ?? [];
        const wantIds = new Map(item.prs.map((p) => [`${p.repo}#${p.number}:${issueKey}`, p]));
        for (const [externalId, p] of wantIds) {
          const row = have.find((r) => r.externalId === externalId);
          const prMeta = { via: "repo_sync", repo: p.repo, number: p.number, mergeSha: p.mergeSha, mergedAt: p.mergedAt };
          if (!row) {
            await tx
              .insert(issueExternalRefs)
              .values({
                workspaceId: ws,
                issueId,
                system: SYNC_PR_SYSTEM,
                externalId,
                url: `https://github.com/${p.repo}/pull/${p.number}`,
                meta: prMeta,
              })
              .onConflictDoNothing();
          } else if ((row.meta as { via?: string } | null)?.via === "repo_sync" && !samePrs(row.meta, p)) {
            await tx.update(issueExternalRefs).set({ meta: prMeta }).where(eq(issueExternalRefs.id, row.id));
          }
        }
        for (const row of have) {
          if ((row.meta as { via?: string } | null)?.via === "repo_sync" && !wantIds.has(row.externalId)) {
            await tx.delete(issueExternalRefs).where(eq(issueExternalRefs.id, row.id));
          }
        }
      }

      // labels: add the wanted ones, keep everything users added, swap stale phase labels
      const mine = labelsByIssue.get(issueId) ?? [];
      for (const name of wantedLabels) {
        if (mine.some((l) => l.name === name)) continue;
        await tx.insert(issueLabels).values({ issueId, labelId: await labelId(name) }).onConflictDoNothing();
      }
      for (const l of mine) {
        if (l.name.startsWith(PHASE_LABEL_PREFIX) && !wantedLabels.includes(l.name)) {
          await tx
            .delete(issueLabels)
            .where(and(eq(issueLabels.issueId, issueId), eq(issueLabels.labelId, l.labelId)));
        }
      }
    }

    // mirrored issues whose item left the file: cancel the open ones, keep done ones
    for (const o of orphans) {
      if (adoptedRefIds.has(o.refId)) continue;
      if (await cancelMirroredIssue(tx, ws, o.issue, ctx.actor, now, { reason: "item_removed", plan: source })) {
        canceled++;
      }
    }

    const unitItems = input.items.filter((i) => i.kind === "unit");
    await writeDependencyEdges(
      tx,
      ctx,
      unitItems.map((i) => ({ id: i.refId, dependencies: i.dependsOn })),
      issueOfRef,
    );

    const appliedUnitIds = unitItems.map((i) => i.refId.slice(prefix.length));
    await tx
      .insert(repoPlanSources)
      .values({
        workspaceId: ws,
        repoId: input.repoId,
        path,
        kind: input.kind,
        scope: input.scope,
        blobSha: input.blobSha,
        title: input.planTitle,
        status: input.status,
        milestoneId,
        warnings: input.warnings,
        appliedUnitIds,
        removedAt: null,
      })
      .onConflictDoUpdate({
        target: [repoPlanSources.workspaceId, repoPlanSources.repoId, repoPlanSources.path],
        set: {
          kind: input.kind,
          blobSha: input.blobSha,
          title: input.planTitle,
          status: input.status,
          milestoneId,
          warnings: input.warnings,
          appliedUnitIds,
          removedAt: null,
          updatedAt: now,
        },
      });

    if (input.recordImport && input.kind === "plan") {
      await tx.insert(planImports).values({
        workspaceId: ws,
        projectId: input.projectId,
        repo,
        path,
        sha: input.sha,
        title: input.planTitle,
        units: unitItems
          .map((i) => ({ id: i.refId.slice(prefix.length), title: i.title, phase: i.phaseLabel?.slice(PHASE_LABEL_PREFIX.length) ?? null })),
        importedAt: now,
      });
    }
    return { milestoneId, created, updated, unchanged, canceled, createdForHooks };
  });

  for (const i of result.createdForHooks) {
    track(
      queueDeliveries({
        workspaceId: ws,
        entityType: "issue",
        entityId: i.id,
        action: "created",
        actorType: ctx.actor.type,
        actorId: ctx.actor.id,
        after: { key: i.key, title: i.title, state: i.state },
        issueKey: i.key,
      }),
    );
  }
  return {
    milestoneId: result.milestoneId,
    created: result.created,
    updated: result.updated,
    unchanged: result.unchanged,
    canceled: result.canceled,
  };
}
