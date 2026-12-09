// Issue create, list, detail and patch — the core CRUD surface.
import { zValidator } from "@hono/zod-validator";
import { and, asc, desc, eq, exists, gt, ilike, inArray, lt, not, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { canTransition, InvalidTransitionError } from "@tallyline/types";
import { db } from "../../db/client.js";
import { comments, events, issueExternalRefs, issueLabels, issueRelations, issues, labels, projects, teams } from "../../db/schema.js";
import { actorFromHeaders } from "../../lib/actor.js";
import { apiError, HttpError } from "../../lib/errors.js";
import { aiEnabledFor } from "../../services/ai-seam.js";
import { idempotent } from "../../lib/idempotency.js";
import { expectedVersion, staleWriteResponse } from "../../lib/write-contract.js";
import { decodeCursor, encodeCursor } from "../../lib/pagination.js";
import { createDispatch } from "../../services/dispatch.js";
import { assertWithinLimit } from "../../services/entitlements.js";
import { createIssue, moveIssueToTeam, transitionIssue, withUrl } from "../../services/issues.js";
import { assertNotRepoOwned, type OwnedField } from "../../services/repo-owned.js";
import { notifyUsers } from "../../services/notifications.js";
import { requireHumanReviewer, requireRole } from "../../services/members.js";
import { requireWorkspace } from "../workspaces.js";
import { clock } from "../../services/clock.js";
import { assist, BULK_MAX, bulkSchema, createSchema, findIssue, listQuerySchema, patchSchema, replaceIssueLabels, setIssueLabels, slack, validateAgentActor, validateAssignee, validateCycle, validateDelegate, validateMilestone, validateParent, validateProject } from "./shared.js";

export const coreIssueRoutes = new Hono()
  .post(
    "/workspaces/:ws/issues/bulk",
    zValidator("json", bulkSchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      requireRole(c, "admin");
      const body = c.req.valid("json");
      const ids = [...new Set(body.ids)];
      if (ids.length > BULK_MAX) {
        throw new HttpError(422, "TOO_MANY", `at most ${BULK_MAX} issues per call`);
      }
      // every id must be in this workspace, or nothing changes
      const rows = await db
        .select({ id: issues.id, teamId: issues.teamId, projectId: issues.projectId })
        .from(issues)
        .where(and(eq(issues.workspaceId, ws.id), inArray(issues.id, ids)));
      if (rows.length !== ids.length) {
        throw new HttpError(404, "NOT_FOUND", "issue not found");
      }
      // a project move strands a repo-owned issue's milestone: refuse before
      // any row is written
      if (body.projectId !== undefined) {
        const moving = rows.filter((r) => r.projectId !== body.projectId).map((r) => r.id);
        await assertNotRepoOwned(db, ws.id, moving, ["milestone"], actorFromHeaders(c));
      }
      if (body.projectId) {
        const [p] = await db
          .select({ teamId: projects.teamId })
          .from(projects)
          .where(and(eq(projects.id, body.projectId), eq(projects.workspaceId, ws.id)));
        if (!p) throw new HttpError(422, "INVALID_PROJECT", "project not in workspace");
        if (p.teamId !== null && rows.some((r) => r.teamId !== p.teamId)) {
          throw new HttpError(422, "INVALID_PROJECT", "project belongs to a different team");
        }
      }
      const labelIds = [...new Set(body.addLabelIds ?? [])];
      if (labelIds.length) {
        const found = await db
          .select({ id: labels.id })
          .from(labels)
          .where(and(eq(labels.workspaceId, ws.id), inArray(labels.id, labelIds)));
        if (found.length !== labelIds.length) {
          throw new HttpError(422, "INVALID_LABELS", "label id not in workspace");
        }
      }
      await db.transaction(async (tx) => {
        if (body.projectId !== undefined) {
          await tx
            .update(issues)
            .set({ projectId: body.projectId, updatedAt: clock.now() })
            .where(and(eq(issues.workspaceId, ws.id), inArray(issues.id, ids)));
        }
        if (labelIds.length) {
          await tx
            .insert(issueLabels)
            .values(ids.flatMap((issueId) => labelIds.map((labelId) => ({ issueId, labelId }))))
            .onConflictDoNothing();
        }
      });
      return c.json({ updated: ids.length });
    },
  )
  .post(
    "/workspaces/:ws/issues",
    idempotent,
    zValidator("json", createSchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const body = c.req.valid("json");
      const actor = actorFromHeaders(c);
      await validateAgentActor(ws.id, actor);

      const [team] = body.teamKey
        ? await db
            .select()
            .from(teams)
            .where(
              and(eq(teams.workspaceId, ws.id), eq(teams.key, body.teamKey)),
            )
        : await db
            .select()
            .from(teams)
            .where(eq(teams.workspaceId, ws.id))
            .orderBy(teams.createdAt)
            .limit(1);
      if (!team) throw new HttpError(404, "NOT_FOUND", "team not found");
      if (body.cycleId) await validateCycle(ws.id, team.id, body.cycleId);
      if (body.projectId)
        await validateProject(ws.id, team.id, body.projectId);
      if (body.milestoneId)
        await validateMilestone(ws.id, body.projectId ?? null, body.milestoneId);
      if (body.parentId) await validateParent(ws.id, body.parentId);
      // validate before creating: a 422 must not leave an orphan issue behind
      if (body.assigneeId && body.assigneeType) {
        await validateAssignee(ws.id, body.assigneeType, body.assigneeId);
      }
      // assigning to an agent starts a run: refuse before writing anything
      if (body.assigneeType === "agent" && body.assigneeId) {
        await assertWithinLimit("agent_runs", ws.id);
      }
      await validateDelegate(ws.id, body.delegateType, body.delegateId);

      const issue = await createIssue({
        workspaceId: ws.id,
        teamId: team.id,
        title: body.title,
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(body.source !== undefined ? { source: body.source } : {}),
        state: body.state,
        creator: actor,
      });

      if (body.labelIds?.length) {
        await setIssueLabels(issue.id, ws.id, body.labelIds);
      }
      let result = issue;
      if (
        body.priority !== undefined ||
        body.assigneeId !== undefined ||
        body.delegateType !== undefined ||
        body.delegateId !== undefined ||
        body.cycleId !== undefined ||
        body.projectId !== undefined ||
        body.milestoneId !== undefined ||
        body.parentId !== undefined
      ) {
        const [updated] = await db
          .update(issues)
          .set({
            ...(body.priority !== undefined
              ? { priority: body.priority }
              : {}),
            ...(body.assigneeType !== undefined
              ? { assigneeType: body.assigneeType }
              : {}),
            ...(body.assigneeId !== undefined
              ? { assigneeId: body.assigneeId }
              : {}),
            ...(body.delegateType !== undefined
              ? { delegateType: body.delegateType }
              : {}),
            ...(body.delegateId !== undefined
              ? { delegateId: body.delegateId }
              : {}),
            ...(body.cycleId !== undefined ? { cycleId: body.cycleId } : {}),
            ...(body.projectId !== undefined
              ? { projectId: body.projectId }
              : {}),
            ...(body.milestoneId !== undefined
              ? { milestoneId: body.milestoneId }
              : {}),
            ...(body.parentId !== undefined
              ? { parentId: body.parentId }
              : {}),
          })
          .where(eq(issues.id, issue.id))
          .returning();
        if (updated) result = updated;
      }

      // create-time human assignment → inbox row (agent assignment at
      // create does NOT dispatch — dispatch is PATCH/mention only)
      if (body.assigneeType === "human" && body.assigneeId) {
        await notifyUsers(ws.id, [body.assigneeId], {
          kind: "assigned",
          issueId: result.id,
          actor,
        });
      }

      if (body.assigneeType === "agent") {
        await db.insert(events).values({
          workspaceId: ws.id,
          entityType: "issue",
          entityId: result.id,
          action: "deprecated_agent_assignee",
          actorType: actor.type,
          actorId: actor.id,
          after: { assigneeId: body.assigneeId ?? null },
        });
      }

      if (body.delegateType === "agent" && body.delegateId) {
        await createDispatch({
          workspaceId: ws.id,
          issueId: result.id,
          agentId: body.delegateId,
          trigger: "assign",
        });
      }

      // `?dupCheck=1` runs semantic duplicate detection on the way out —
      // opt-in per request, LLM-disabled workspaces just get the issue back
      if (c.req.query("dupCheck") && (await aiEnabledFor(ws.id))) {
        try {
          const possibleDuplicates = await assist.checkDuplicates(
            ws.id,
            body.title,
            body.description,
          );
          return c.json({ ...withUrl(result), possibleDuplicates }, 201);
        } catch {
          // dup detection is advisory — never fail the create over it
        }
      }
      return c.json(withUrl(result), 201);
    },
  )
  .get(
    "/workspaces/:ws/issues",
    zValidator("query", listQuerySchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const q = c.req.valid("query");

      const filters: SQL[] = [eq(issues.workspaceId, ws.id)];
      if (q.state?.length) filters.push(inArray(issues.state, q.state));
      if (q.priority?.length)
        filters.push(inArray(issues.priority, q.priority));
      if (q.assignee) filters.push(eq(issues.assigneeId, q.assignee));
      if (q.delegate) filters.push(eq(issues.delegateId, q.delegate));
      if (q.unblocked) {
        // blocked = some "blocks" edge points here from an issue that is not finished
        const blocker = alias(issues, "blocker");
        filters.push(
          not(
            exists(
              db
                .select({ one: issueRelations.id })
                .from(issueRelations)
                .innerJoin(blocker, eq(blocker.id, issueRelations.sourceIssueId))
                .where(
                  and(
                    eq(issueRelations.workspaceId, ws.id),
                    eq(issueRelations.targetIssueId, issues.id),
                    eq(issueRelations.relationType, "blocks"),
                    notInArray(blocker.state, ["done", "canceled", "duplicate"]),
                  ),
                ),
            ),
          ),
        );
      }
      if (q.cycle) filters.push(eq(issues.cycleId, q.cycle));
      if (q.project) filters.push(eq(issues.projectId, q.project));
      if (q.milestone) filters.push(eq(issues.milestoneId, q.milestone));
      if (q.source) filters.push(eq(issues.source, q.source));
      if (q.search) {
        // title, description, issue key and comment bodies; the term is literal
        // text, so LIKE wildcards in it are escaped
        const term = `%${q.search.replace(/[\\%_]/g, "\\$&")}%`;
        filters.push(
          or(
            ilike(issues.title, term),
            ilike(issues.description, term),
            ilike(issues.key, term),
            exists(
              db
                .select({ one: comments.id })
                .from(comments)
                .where(
                  and(
                    eq(comments.issueId, issues.id),
                    eq(comments.workspaceId, ws.id),
                    ilike(comments.body, term),
                  ),
                ),
            ),
          )!,
        );
      }
      if (q.team) {
        const [team] = await db
          .select({ id: teams.id })
          .from(teams)
          .where(
            and(eq(teams.workspaceId, ws.id), eq(teams.key, q.team)),
          );
        if (!team) return apiError(c, 404, "NOT_FOUND", "team not found");
        filters.push(eq(issues.teamId, team.id));
      }
      if (q.label) {
        filters.push(
          inArray(
            issues.id,
            db
              .select({ id: issueLabels.issueId })
              .from(issueLabels)
              .where(eq(issueLabels.labelId, q.label)),
          ),
        );
      }
      // delta mode orders by the change time, truncated to the milliseconds a JS
      // Date can carry, so a cursor built from a returned row never lands
      // before that row's own microseconds and loops
      const changedAt = sql`date_trunc('milliseconds', ${issues.updatedAt})`;
      const DELTA = "d.";
      if (q.updatedSince) filters.push(sql`${changedAt} >= ${new Date(q.updatedSince)}`);
      if (q.cursor) {
        const delta = q.cursor.startsWith(DELTA);
        if (delta !== Boolean(q.updatedSince)) {
          return apiError(c, 400, "BAD_CURSOR", "cursor does not belong to this kind of listing");
        }
        const cur = decodeCursor(delta ? q.cursor.slice(DELTA.length) : q.cursor);
        if (!cur || Number.isNaN(Date.parse(cur.createdAt))) {
          return apiError(c, 400, "BAD_CURSOR", "invalid cursor");
        }
        const at = new Date(cur.createdAt);
        filters.push(
          delta
            ? or(
                sql`${changedAt} > ${at}`,
                and(sql`${changedAt} = ${at}`, gt(issues.id, cur.id)),
              )!
            : or(lt(issues.createdAt, at), and(eq(issues.createdAt, at), lt(issues.id, cur.id)))!,
        );
      }

      const rows = await db
        .select()
        .from(issues)
        .where(and(...filters))
        .orderBy(...(q.updatedSince ? [asc(changedAt), asc(issues.id)] : [desc(issues.createdAt), desc(issues.id)]))
        .limit(q.limit + 1);

      const hasMore = rows.length > q.limit;
      const page = hasMore ? rows.slice(0, q.limit) : rows;
      const last = page.at(-1);
      // one batched label read per page — rows render chips without N+1
      const pageIds = page.map((i) => i.id);
      const labelRows = pageIds.length
        ? await db
            .select({
              issueId: issueLabels.issueId,
              id: labels.id,
              name: labels.name,
              color: labels.color,
            })
            .from(issueLabels)
            .innerJoin(labels, eq(labels.id, issueLabels.labelId))
            .where(inArray(issueLabels.issueId, pageIds))
        : [];
      const labelsByIssue = new Map<
        string,
        { id: string; name: string; color: string }[]
      >();
      for (const l of labelRows) {
        const arr = labelsByIssue.get(l.issueId) ?? [];
        arr.push({ id: l.id, name: l.name, color: l.color });
        labelsByIssue.set(l.issueId, arr);
      }
      // U19: one batched read marks rows held by an unfinished blocker,
      // the same rule the `unblocked` filter uses
      const blockedIds = new Set<string>();
      if (pageIds.length) {
        const blocker = alias(issues, "blocker");
        const held = await db
          .selectDistinct({ id: issueRelations.targetIssueId })
          .from(issueRelations)
          .innerJoin(blocker, eq(blocker.id, issueRelations.sourceIssueId))
          .where(
            and(
              eq(issueRelations.workspaceId, ws.id),
              inArray(issueRelations.targetIssueId, pageIds),
              eq(issueRelations.relationType, "blocks"),
              notInArray(blocker.state, ["done", "canceled", "duplicate"]),
            ),
          );
        for (const h of held) blockedIds.add(h.id);
      }
      return c.json({
        issues: page.map((i) => ({
          ...withUrl(i),
          labels: labelsByIssue.get(i.id) ?? [],
          blocked: blockedIds.has(i.id),
        })),
        nextCursor:
          hasMore && last
            ? q.updatedSince
              ? DELTA + encodeCursor({ createdAt: last.updatedAt.toISOString(), id: last.id })
              : encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
            : null,
      });
    },
  )
  .get("/workspaces/:ws/issues/:key", async (c) => {
    const ws = await requireWorkspace(c);
    const issue = await findIssue(ws.id, c.req.param("key"));
    const children = await db
      .select({ id: issues.id, key: issues.key, title: issues.title })
      .from(issues)
      .where(
        and(
          eq(issues.workspaceId, ws.id),
          eq(issues.parentId, issue.id),
        ),
      );
    const issueLabelRows = await db
      .select({ id: labels.id, name: labels.name, color: labels.color })
      .from(labels)
      .innerJoin(
        issueLabels,
        and(
          eq(issueLabels.labelId, labels.id),
          eq(issueLabels.issueId, issue.id),
        ),
      );
    const prRows = await db
      .select({
        url: issueExternalRefs.url,
        meta: issueExternalRefs.meta,
      })
      .from(issueExternalRefs)
      .where(
        and(
          eq(issueExternalRefs.workspaceId, ws.id),
          eq(issueExternalRefs.issueId, issue.id),
          eq(issueExternalRefs.system, "github_pr"),
        ),
      )
      .orderBy(asc(issueExternalRefs.createdAt));
    const pullRequests = prRows.map((r) => ({
      ...(r.meta as { repo: string; number: number; title: string; state: string }),
      url: r.url,
    }));
    return c.json({ ...withUrl(issue), children, labels: issueLabelRows, pullRequests });
  })
  .patch(
    "/workspaces/:ws/issues/:key",
    idempotent,
    zValidator("json", patchSchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const body = c.req.valid("json");
      const actor = actorFromHeaders(c);
      // the key in the path may be an alias a team move left behind
      const original = await findIssue(ws.id, c.req.param("key"));
      let key = original.key;
      // a team change is validated up front: a team of another workspace is
      // a 404 (never a 403), and cycle/project checks run against the target
      let targetTeamId = original.teamId;
      if (body.teamId !== undefined && body.teamId !== original.teamId) {
        const [target] = await db
          .select({ id: teams.id })
          .from(teams)
          .where(and(eq(teams.id, body.teamId), eq(teams.workspaceId, ws.id)));
        if (!target) throw new HttpError(404, "NOT_FOUND", "team not found");
        targetTeamId = target.id;
      }

      // C6: refuse a stale write before anything is validated or written
      const expected = expectedVersion(c);
      if (expected !== undefined) {
        const current = await findIssue(ws.id, key);
        if (current.version !== expected) return staleWriteResponse(c, current);
      }

      // Validate mutations before committing any of them — a 422 must not
      // leave a half-applied patch (e.g. state moved, cycle rejected).
      if (body.assigneeId && body.assigneeType) {
        await validateAssignee(ws.id, body.assigneeType, body.assigneeId);
      }
      // assigning to an agent starts a run: refuse before writing anything
      if (
        (body.assigneeType === "agent" && body.assigneeId) ||
        (body.delegateType === "agent" && body.delegateId)
      ) {
        await assertWithinLimit("agent_runs", ws.id);
      }
      await validateDelegate(ws.id, body.delegateType, body.delegateId);
      if (body.parentId) await validateParent(ws.id, body.parentId, key);
      if (body.labelIds?.length) {
        const found = await db
          .select({ id: labels.id })
          .from(labels)
          .where(
            and(
              eq(labels.workspaceId, ws.id),
              inArray(labels.id, body.labelIds),
            ),
          );
        if (found.length !== new Set(body.labelIds).size) {
          throw new HttpError(
            422,
            "INVALID_LABELS",
            "label id not in workspace",
          );
        }
      }
      // an explicit milestone change; a project move without one drops a
      // milestone that no longer matches the project (below)
      let clearMilestone = false;
      if (body.cycleId || body.projectId !== undefined || body.milestoneId) {
        const issue = original;
        if (body.cycleId)
          await validateCycle(ws.id, targetTeamId, body.cycleId);
        if (body.projectId)
          await validateProject(ws.id, targetTeamId, body.projectId);
        const project =
          body.projectId !== undefined ? body.projectId : issue.projectId;
        if (body.milestoneId) {
          await validateMilestone(ws.id, project, body.milestoneId);
        } else if (
          body.milestoneId === undefined &&
          body.projectId !== undefined &&
          body.projectId !== issue.projectId
        ) {
          clearMilestone = true;
        }
      }
      // repo-owned issues (KTD1) refuse state, title, description and milestone
      // edits before anything is written; a project move that drops the
      // milestone counts as a milestone edit
      // only a guarded field whose value actually differs counts: a client
      // echoing the current title, description, state or milestone is not an edit
      const nextState = body.state !== undefined && body.state !== original.state ? body.state : undefined;
      const ownedFields: OwnedField[] = [];
      if (nextState !== undefined) ownedFields.push("state");
      if (body.title !== undefined && body.title !== original.title) ownedFields.push("title");
      if (body.description !== undefined && (body.description ?? "") !== (original.description ?? "")) {
        ownedFields.push("description");
      }
      if (
        (body.milestoneId !== undefined && body.milestoneId !== original.milestoneId) ||
        (clearMilestone && original.milestoneId !== null)
      ) {
        ownedFields.push("milestone");
      }
      await assertNotRepoOwned(db, ws.id, [original.id], ownedFields, actor);
      // a state change is validated before the team move too: a refused
      // transition (409) or human-only review decision (403) must not leave
      // the issue moved but not transitioned
      if (nextState !== undefined) {
        if (!canTransition(original.state, nextState)) {
          throw new InvalidTransitionError(original.state, nextState);
        }
        if (
          c.get("agentAuth") &&
          original.state === "in_review" &&
          (nextState === "done" || nextState === "in_progress")
        ) {
          requireHumanReviewer(c);
        }
      }
      // the move itself: new key, old key kept as an alias, one event. It runs
      // before the remaining field writes, which address the issue by new key
      if (targetTeamId !== original.teamId) {
        const result = await moveIssueToTeam(ws.id, original.id, targetTeamId, actor);
        key = result.issue.key;
      }
      if (nextState !== undefined) {
        // approving (-> done) or sending back (-> in_progress) a review item
        // is a human decision; agents may only move work INTO in_review
        if (c.get("agentAuth")) {
          const current = await findIssue(ws.id, key);
          if (
            current.state === "in_review" &&
            (nextState === "done" || nextState === "in_progress")
          ) {
            requireHumanReviewer(c);
          }
        }
        await transitionIssue(ws.id, key, nextState, actor);
        // terminal transition → resolution reply in the linked slack thread
        if (["done", "canceled", "duplicate"].includes(nextState)) {
          const updated = await findIssue(ws.id, key);
          slack.notifyResolution(updated.id, nextState, actor).catch(() => {});
        }
      }

      const fields: Partial<typeof issues.$inferInsert> = {};
      if (body.title !== undefined && body.title !== original.title) fields.title = body.title;
      if (body.description !== undefined && (body.description ?? "") !== (original.description ?? "")) {
        fields.description = body.description;
      }
      if (body.priority !== undefined) fields.priority = body.priority;
      if (body.estimate !== undefined) fields.estimate = body.estimate;
      if (body.dueDate !== undefined)
        fields.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      if (body.assigneeType !== undefined)
        fields.assigneeType = body.assigneeType;
      if (body.assigneeId !== undefined) fields.assigneeId = body.assigneeId;
      if (body.delegateType !== undefined)
        fields.delegateType = body.delegateType;
      if (body.delegateId !== undefined) fields.delegateId = body.delegateId;
      if (body.cycleId !== undefined) fields.cycleId = body.cycleId;
      if (body.projectId !== undefined) fields.projectId = body.projectId;
      if (body.milestoneId !== undefined) {
        if (body.milestoneId !== original.milestoneId) fields.milestoneId = body.milestoneId;
      } else if (clearMilestone) fields.milestoneId = null;
      if (body.parentId !== undefined) fields.parentId = body.parentId;

      // prior assignee / delegate for the change-detection below — one extra
      // read only when the patch touches assignment or delegation
      const prevAssignment =
        body.assigneeId !== undefined ||
        body.assigneeType !== undefined ||
        body.delegateId !== undefined ||
        body.delegateType !== undefined
          ? await db
              .select({
                assigneeType: issues.assigneeType,
                assigneeId: issues.assigneeId,
                delegateType: issues.delegateType,
                delegateId: issues.delegateId,
              })
              .from(issues)
              .where(
                and(
                  eq(issues.workspaceId, ws.id),
                  eq(issues.key, key),
                ),
              )
              .then((r) => r[0] ?? null)
          : null;

      let issue;
      if (Object.keys(fields).length > 0) {
        fields.updatedAt = clock.now();
        [issue] = await db
          .update(issues)
          .set(fields)
          .where(
            and(eq(issues.workspaceId, ws.id), eq(issues.key, key)),
          )
          .returning();
        // no row matched: unknown key (or another tenant's) is a 404, never a
        // 200 with an empty body
        if (!issue) issue = await findIssue(ws.id, key);
      } else {
        issue = await findIssue(ws.id, key);
      }
      if (body.labelIds !== undefined && issue) {
        await replaceIssueLabels(issue.id, ws.id, body.labelIds);
      }
      if (body.assigneeType === "agent" && issue) {
        await db.insert(events).values({
          workspaceId: ws.id,
          entityType: "issue",
          entityId: issue.id,
          action: "deprecated_agent_assignee",
          actorType: actor.type,
          actorId: actor.id,
          after: { assigneeId: body.assigneeId ?? null },
        });
      }
      // Dispatch triggers: the delegate (changed), and the legacy agent
      // assignee (deprecated but still dispatches — clients that only set
      // assigneeType='agent' must keep working). One dispatch per distinct
      // agent, so a client sending both for the same agent isn't doubled.
      if (issue) {
        const dispatchAgents = new Set<string>();
        if (
          body.delegateType === "agent" &&
          body.delegateId &&
          (prevAssignment?.delegateType !== "agent" ||
            prevAssignment?.delegateId !== body.delegateId)
        ) {
          dispatchAgents.add(body.delegateId);
        }
        if (body.assigneeType === "agent" && body.assigneeId) {
          dispatchAgents.add(body.assigneeId);
        }
        for (const agentId of dispatchAgents) {
          await createDispatch({
            workspaceId: ws.id,
            issueId: issue.id,
            agentId,
            trigger: "assign",
          });
        }
      }
      // human assignment change → inbox row (re-assigning the same person
      // doesn't re-notify)
      if (
        body.assigneeType === "human" &&
        body.assigneeId &&
        issue &&
        prevAssignment?.assigneeId !== body.assigneeId
      ) {
        await notifyUsers(ws.id, [body.assigneeId], {
          kind: "assigned",
          issueId: issue.id,
          actor,
        });
      }
      return c.json(issue ? withUrl(issue) : issue);
    },
  )
;
