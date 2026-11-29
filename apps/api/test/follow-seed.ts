import { expect } from "vitest";
import type { PlanImportDiff } from "@tallyline/types";
import { db } from "../src/db/client.js";
import { agentActivities, agentSessions, githubRepos, issueExternalRefs, issues } from "../src/db/schema.js";
import { and, eq } from "drizzle-orm";
import { app } from "../src/index.js";
import { mkDispatch, type Tenant } from "./tenants.js";

// Seeding helpers for the Follow suites: plans come in through the real
// import route, so the plan refs and plan_imports rows are the ones the
// product writes.

export const REPO = "acme-labs/harbor-ledger";
export const PLAN_PATH = "docs/plans/ledger-export-plan.md";

export function planMarkdown(units: [string, string][]): string {
  return [
    "# Ledger export",
    "",
    "## Implementation Units",
    "",
    ...units.flatMap(([id, title]) => [`### ${id}. ${title}`, "", `**Goal:** Goal of ${id}.`, "", "**Dependencies:** none.", ""]),
  ].join("\n");
}

export const THREE: [string, string][] = [
  ["U1", "Export schema"],
  ["U2", "CSV writer"],
  ["U3", "Reconciliation job"],
];

export async function importPlan(
  t: Tenant,
  projectId: string,
  units: [string, string][],
  opts: { path?: string; sha?: string; mode?: "dry_run" | "apply" } = {},
) {
  const body = {
    project: projectId,
    teamKey: t.team.key,
    plan: {
      scope: "FL",
      source: { repo: REPO, path: opts.path ?? PLAN_PATH, sha: opts.sha ?? "abc1234" },
      markdown: planMarkdown(units),
    },
  };
  const send = async (extra: Record<string, unknown>) => {
    const res = await app.fetch(
      new Request(`http://api.test/v1/workspaces/${t.ws.slug}/import/plan`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${t.pats.write}` },
        body: JSON.stringify({ ...body, ...extra }),
      }),
    );
    return { status: res.status, json: (await res.json()) as PlanImportDiff & { diff?: PlanImportDiff } };
  };
  const dry = await send({});
  expect(dry.status).toBe(200);
  if (opts.mode === "dry_run") return dry;
  const applied = await send({ mode: "apply", diffHash: dry.json.diffHash });
  expect(applied.status).toBe(200);
  return applied;
}

/** the issue the import created for a unit */
export async function issueOfUnit(t: Tenant, unitId: string, path = PLAN_PATH) {
  const [row] = await db
    .select({ issue: issues })
    .from(issueExternalRefs)
    .innerJoin(issues, eq(issues.id, issueExternalRefs.issueId))
    .where(
      and(
        eq(issueExternalRefs.workspaceId, t.ws.id),
        eq(issueExternalRefs.system, "plan"),
        eq(issueExternalRefs.externalId, `${REPO}:${path}:${unitId}`),
      ),
    );
  return row!.issue;
}

export async function mkSession(
  t: Tenant,
  issueId: string,
  over: Partial<typeof agentSessions.$inferInsert> = {},
) {
  const dispatch = await mkDispatch(t, issueId);
  const [row] = await db
    .insert(agentSessions)
    .values({
      workspaceId: t.ws.id,
      dispatchId: dispatch.id,
      issueId,
      agentId: t.agent.id,
      status: "active",
      lastActivityAt: new Date(),
      ...over,
    })
    .returning();
  return row!;
}

export async function mkElicitation(t: Tenant, sessionId: string, body: string) {
  await db.insert(agentActivities).values({
    sessionId,
    workspaceId: t.ws.id,
    type: "elicitation",
    content: { body },
    actorType: "agent",
    actorId: t.agent.id,
  });
}

let installationSeq = 5_000;
export async function bindRepo(
  t: Tenant,
  projectId: string,
  fullName = REPO,
  over: Partial<typeof githubRepos.$inferInsert> = {},
) {
  const installationId = ++installationSeq + Math.floor(Math.random() * 100_000);
  // a repo name is unique per workspace: a later test's binding replaces an earlier one
  await db.delete(githubRepos).where(and(eq(githubRepos.workspaceId, t.ws.id), eq(githubRepos.fullName, fullName)));
  const [row] = await db
    .insert(githubRepos)
    .values({ workspaceId: t.ws.id, installationId, fullName, projectId, enabled: true, ...over })
    .returning();
  return row!;
}

export async function mkPrRef(
  t: Tenant,
  issueId: string,
  repo: string,
  number: number,
  meta: { title: string; state: string },
) {
  await db.insert(issueExternalRefs).values({
    workspaceId: t.ws.id,
    issueId,
    system: "github_pr",
    externalId: `${repo}#${number}:${issueId}`,
    url: `https://github.com/${repo}/pull/${number}`,
    meta: { repo, number, ...meta },
  });
}
