import { randomBytes } from "node:crypto";
import { db } from "../src/db/client.js";
import {
  devices,
  pairingCodes,
  pushPreferences,
  aiProviders,
  aiUsageLedger,
  agents,
  authProviders,
  comments,
  cycles,
  cycleVelocity,
  dispatchEvents,
  agentActivities,
  agentSessions,
  dispatches,
  events,
  githubInstallations,
  glitchtipConnections,
  glitchtipIntegrations,
  glitchtipIssues,
  glitchtipProjectLinks,
  githubIssueLinks,
  githubRepos,
  invites,
  issueExternalRefs,
  issueKeyAliases,
  issueLabels,
  intakeCredentials,
  intakeEvents,
  issueRelations,
  issueSuggestions,
  issues,
  labels,
  notifications,
  oauthCodes,
  oauthGrants,
  planImports,
  repoPlanSources,
  projectMilestones,
  projectUpdates,
  projects,
  reporterHandles,
  reporterReplyDeliveries,
  slackLinks,
  teams,
  usageDaily,
  users,
  views,
  webhookDeliveries,
  webhookEndpoints,
  workflowDefinitions,
  workspaceMembers,
  workspaces,
} from "../src/db/schema.js";
import { RESOURCE } from "../src/services/mcp-oauth.js";
import { createAgentKey } from "../src/services/agents.js";
import { createSession, hashPassword } from "../src/services/auth.js";
import { hashIntakeKey } from "../src/services/intake-credentials.js";
import { hashReporterToken } from "../src/services/reporters.js";
import { createUserToken, hashToken } from "../src/services/tokens.js";

// Two-tenant fixture shared by the permission matrix and the tenancy suite.
// Tenants are created through the same tables the API reads, with every
// tenant-scoped entity populated. Tenant A is created first, so its owner is
// the instance admin (AUTH_ADMIN_EMAILS unset => bootstrap owner).

// random per run: nothing credential-shaped is checked in
export const PASSWORD = `pw-${randomBytes(12).toString("hex")}`;
let passwordHash: string | null = null;

export type Role = "owner" | "admin" | "member";

export interface Person {
  id: string;
  email: string;
  memberRowId: string;
}

export interface Tenant {
  label: string;
  ws: { id: string; slug: string };
  team: { id: string; key: string };
  people: Record<Role, Person>;
  agent: { id: string; name: string };
  agentKeys: { read: string; write: string; readId: string; writeId: string };
  pats: { read: string; write: string; readId: string; writeId: string };
  /** marker embedded in every text field so leaks are greppable */
  sentinel: string;
}

const uniq = () => randomBytes(4).toString("hex");

export async function seedTenant(label: string, teamKey: string): Promise<Tenant> {
  passwordHash ??= hashPassword(PASSWORD);
  const run = uniq();
  const sentinel = `tlysentinel${label}${run}`;
  const [ws] = await db
    .insert(workspaces)
    .values({ slug: `tenant-${label}-${run}`, name: `Tenant ${sentinel}` })
    .returning();
  const [team] = await db
    .insert(teams)
    .values({ workspaceId: ws!.id, key: teamKey, name: `Team ${sentinel}` })
    .returning();

  const people = {} as Record<Role, Person>;
  for (const role of ["owner", "admin", "member"] as const) {
    const email = `${role}-${label}-${run}@matrix.test`;
    const [u] = await db
      .insert(users)
      .values({ email, name: `${role} ${sentinel}`, passwordHash })
      .returning();
    const [m] = await db
      .insert(workspaceMembers)
      .values({ workspaceId: ws!.id, userId: u!.id, role })
      .returning();
    people[role] = { id: u!.id, email, memberRowId: m!.id };
  }

  const [agent] = await db
    .insert(agents)
    .values({
      workspaceId: ws!.id,
      name: `bot-${label}-${run}`,
      harness: "test",
      endpointUrl: `http://127.0.0.1:9/${sentinel}`,
      endpointSecret: `endpoint-secret-${sentinel}`,
    })
    .returning();
  await db.insert(devices).values({
    workspaceId: ws!.id,
    userId: people.owner.id,
    name: `Phone ${sentinel}`,
    platform: "ios",
  });
  await db.insert(pushPreferences).values({
    workspaceId: ws!.id,
    userId: people.owner.id,
    disabledKinds: ["dispatch_failed"],
    tz: `tz-${sentinel}`,
  });
  await db.insert(pairingCodes).values({
    workspaceId: ws!.id,
    userId: people.owner.id,
    codeHash: `seeded-${sentinel}`,
    expiresAt: new Date(Date.now() + 60_000),
  });
  await db.insert(aiProviders).values({
    workspaceId: ws!.id,
    kind: "openai_compatible",
    label: `AI ${sentinel}`,
    baseUrl: "https://ai.example.invalid/v1",
    model: `model-${sentinel}`,
    apiKeyEnc: `v1:sealed-${sentinel}`,
  });
  await db.insert(aiUsageLedger).values({
    workspaceId: ws!.id,
    action: `act-${sentinel}`,
    model: `model-${sentinel}`,
  });
  const kr = await createAgentKey(agent!.id, ws!.id, "read", ["read"]);
  const kw = await createAgentKey(agent!.id, ws!.id, "write", ["read", "write"]);
  const pr = await createUserToken(people.owner.id, ws!.id, "read", ["read"]);
  const pw = await createUserToken(people.owner.id, ws!.id, "write", ["read", "write"]);

  return {
    label,
    ws: { id: ws!.id, slug: ws!.slug },
    team: { id: team!.id, key: teamKey },
    people,
    agent: { id: agent!.id, name: agent!.name },
    agentKeys: { read: kr.key, write: kw.key, readId: kr.id, writeId: kw.id },
    pats: { read: pr.token, write: pw.token, readId: pr.id, writeId: pw.id },
    sentinel,
  };
}

/** a fresh cookie-session token for one of the tenant's people */
export async function newSession(t: Tenant, role: Role): Promise<string> {
  return createSession(t.people[role].id, t.ws.id);
}

// ── entity makers ────────────────────────────────────────────────────────────
// Each creates one fresh row in the tenant, so destructive operations never
// run out of targets and denial is always observed against a real resource.

let issueSeq = 100_000 + (randomBytes(2).readUInt16BE(0) % 1_000) * 100_000;

export async function mkIssue(
  t: Tenant,
  over: Partial<typeof issues.$inferInsert> = {},
) {
  const number = ++issueSeq;
  const [row] = await db
    .insert(issues)
    .values({
      workspaceId: t.ws.id,
      teamId: t.team.id,
      key: `${t.team.key}-${number}`,
      number,
      title: `Issue ${t.sentinel}`,
      description: `desc ${t.sentinel}`,
      ...over,
    })
    .returning();
  return row!;
}

export async function mkProject(t: Tenant) {
  const [row] = await db
    .insert(projects)
    .values({ workspaceId: t.ws.id, name: `Project ${t.sentinel}`, description: t.sentinel })
    .returning();
  return row!;
}

export async function mkMilestone(t: Tenant, projectId: string) {
  const [row] = await db
    .insert(projectMilestones)
    .values({ workspaceId: t.ws.id, projectId, title: `Milestone ${t.sentinel}` })
    .returning();
  return row!;
}

export async function mkProjectUpdate(t: Tenant, projectId: string) {
  const [row] = await db
    .insert(projectUpdates)
    .values({
      workspaceId: t.ws.id,
      projectId,
      health: "on_track",
      body: `Update ${t.sentinel}`,
      authorType: "system",
    })
    .returning();
  return row!;
}

let cycleSeq = 1;
export async function mkCycle(t: Tenant, over: Partial<typeof cycles.$inferInsert> = {}) {
  const [row] = await db
    .insert(cycles)
    .values({
      workspaceId: t.ws.id,
      teamId: t.team.id,
      name: `Cycle ${t.sentinel}`,
      number: ++cycleSeq + Math.floor(Math.random() * 1_000_000),
      startsAt: new Date("2026-10-01T00:00:00Z"),
      endsAt: new Date("2026-10-14T00:00:00Z"),
      ...over,
    })
    .returning();
  return row!;
}

export async function mkLabel(t: Tenant) {
  const [row] = await db
    .insert(labels)
    .values({ workspaceId: t.ws.id, name: `label-${t.sentinel}-${uniq()}`, color: "#aabbcc" })
    .returning();
  return row!;
}

export async function mkComment(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(comments)
    .values({
      workspaceId: t.ws.id,
      issueId,
      actorType: "human",
      actorId: t.people.owner.id,
      body: `comment ${t.sentinel}`,
    })
    .returning();
  return row!;
}

export async function mkEvent(t: Tenant, entityId: string) {
  const [row] = await db
    .insert(events)
    .values({
      workspaceId: t.ws.id,
      entityType: "issue",
      entityId,
      action: "issue_created",
      actorType: "human",
      actorId: t.people.owner.id,
      after: { note: t.sentinel },
    })
    .returning();
  return row!;
}

export async function mkView(t: Tenant, ownerId: string) {
  const [row] = await db
    .insert(views)
    .values({
      workspaceId: t.ws.id,
      ownerId,
      name: `View ${t.sentinel}`,
      filters: { note: t.sentinel },
      shared: true,
    })
    .returning();
  return row!;
}

export async function mkEndpoint(t: Tenant) {
  const [row] = await db
    .insert(webhookEndpoints)
    .values({
      workspaceId: t.ws.id,
      url: `http://127.0.0.1:9/${t.sentinel}`,
      secret: `hook-secret-${t.sentinel}-0123456789`,
    })
    .returning();
  return row!;
}

export async function mkDelivery(t: Tenant, endpointId: string) {
  const [row] = await db
    .insert(webhookDeliveries)
    .values({
      workspaceId: t.ws.id,
      endpointId,
      action: "issue_created",
      payload: { note: t.sentinel },
      status: "delivered",
    })
    .returning();
  return row!;
}

export async function mkDispatch(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(dispatches)
    .values({
      workspaceId: t.ws.id,
      issueId,
      agentId: t.agent.id,
      trigger: "assign",
      status: "claimed",
      commentBody: t.sentinel,
    })
    .returning();
  return row!;
}

export async function mkDispatchEvent(t: Tenant, dispatchId: string) {
  const [row] = await db
    .insert(dispatchEvents)
    .values({
      dispatchId,
      workspaceId: t.ws.id,
      kind: "note",
      message: `progress ${t.sentinel}`,
    })
    .returning();
  return row!;
}

export async function mkAgentSession(t: Tenant, dispatchId: string, issueId: string) {
  const [row] = await db
    .insert(agentSessions)
    .values({
      workspaceId: t.ws.id,
      dispatchId,
      issueId,
      agentId: t.agent.id,
      status: "active",
      lastActivityAt: new Date(),
      plan: { note: t.sentinel },
    })
    .returning();
  return row!;
}

export async function mkAgentActivity(t: Tenant, sessionId: string) {
  const [row] = await db
    .insert(agentActivities)
    .values({
      sessionId,
      workspaceId: t.ws.id,
      type: "thought",
      content: { body: `thinking ${t.sentinel}` },
      actorType: "agent",
      actorId: t.agent.id,
    })
    .returning();
  return row!;
}

export async function mkSuggestion(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(issueSuggestions)
    .values({
      workspaceId: t.ws.id,
      issueId,
      kind: "label",
      suggestedValue: `lbl-${t.sentinel}-${uniq()}`,
      reason: `reason ${t.sentinel}`,
      state: "pending",
    })
    .returning();
  return row!;
}

export async function mkRelation(
  t: Tenant,
  sourceIssueId: string,
  targetIssueId: string,
) {
  const [row] = await db
    .insert(issueRelations)
    .values({
      workspaceId: t.ws.id,
      sourceIssueId,
      targetIssueId,
      relationType: "related",
    })
    .returning();
  return row!;
}

export async function mkWorkflow(t: Tenant) {
  const [row] = await db
    .insert(workflowDefinitions)
    .values({
      workspaceId: t.ws.id,
      name: `wf-${t.sentinel}-${uniq()}`,
      trigger: "issue.transition",
      condition: { to: "in_review" },
      action: { type: "comment", body: `wf ${t.sentinel}` },
      enabled: true,
    })
    .returning();
  return row!;
}

export async function mkInvite(t: Tenant, createdBy: string) {
  const [row] = await db
    .insert(invites)
    .values({
      workspaceId: t.ws.id,
      email: `invitee-${uniq()}@matrix.test`,
      tokenHash: hashToken(`invite-${uniq()}-${uniq()}`),
      role: "member",
      createdBy,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    })
    .returning();
  return row!;
}

export async function mkMember(t: Tenant, role: Role = "member") {
  const email = `extra-${uniq()}@matrix.test`;
  const [u] = await db
    .insert(users)
    .values({ email, name: `extra ${t.sentinel}`, passwordHash: null })
    .returning();
  const [m] = await db
    .insert(workspaceMembers)
    .values({ workspaceId: t.ws.id, userId: u!.id, role })
    .returning();
  return { userId: u!.id, memberRowId: m!.id };
}

export async function mkAgent(t: Tenant) {
  const [row] = await db
    .insert(agents)
    .values({ workspaceId: t.ws.id, name: `extra-${uniq()}`, harness: "test" })
    .returning();
  return row!;
}

export async function mkOauthGrant(t: Tenant, userId: string) {
  const [agent] = await db
    .insert(agents)
    .values({ workspaceId: t.ws.id, name: `connector-${uniq()}`, harness: "mcp-connector" })
    .returning();
  const [row] = await db
    .insert(oauthGrants)
    .values({
      userId,
      workspaceId: t.ws.id,
      agentId: agent!.id,
      clientId: `tly_cli_${uniq()}`,
      clientName: `Connector ${t.sentinel}`,
      scopes: ["read"],
      resource: RESOURCE,
    })
    .returning();
  return row!;
}

export async function mkAgentKey(t: Tenant, agentId: string) {
  return createAgentKey(agentId, t.ws.id, `k-${uniq()}`, ["read"]);
}

export async function mkToken(t: Tenant, userId: string) {
  return createUserToken(userId, t.ws.id, `pat ${t.sentinel}-${uniq()}`, ["read"]);
}

/** an intake credential row; the plaintext is discarded — only its hash lives */
export async function mkIntakeCredential(t: Tenant, projectId?: string) {
  const key = `tlintake_${randomBytes(24).toString("base64url")}`;
  const [row] = await db
    .insert(intakeCredentials)
    .values({
      workspaceId: t.ws.id,
      projectId: projectId ?? (await mkProject(t)).id,
      teamId: t.team.id,
      label: `intake ${t.sentinel}-${uniq()}`,
      keyHash: hashIntakeKey(key),
      keyLast4: key.slice(-4),
      createdBy: t.people.owner.id,
    })
    .returning();
  return row!;
}

/** a live reporter handle for one issue; the plaintext token is discarded */
export async function mkReporterHandle(
  t: Tenant,
  issueId: string,
  credentialId: string | null = null,
) {
  const token = `tlreport_${randomBytes(24).toString("base64url")}`;
  const [row] = await db
    .insert(reporterHandles)
    .values({
      workspaceId: t.ws.id,
      issueId,
      credentialId,
      reporterEmail: `reporter-${t.sentinel}@example.test`,
      reporterName: `Reporter ${t.sentinel}`,
      tokenHash: hashReporterToken(token),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    })
    .returning();
  return row!;
}

/** one staff reply that reached a reporter (unique per comment) */
export async function mkReporterReplyDelivery(
  t: Tenant,
  issueId: string,
  handleId: string,
  commentId: string,
) {
  const [row] = await db
    .insert(reporterReplyDeliveries)
    .values({
      workspaceId: t.ws.id,
      issueId,
      handleId,
      commentId,
      toEmail: `reporter-${t.sentinel}@example.test`,
    })
    .returning();
  return row!;
}

/** an intake key whose plaintext the caller holds (public routes need the key) */
export async function mkIntakeKey(t: Tenant): Promise<string> {
  const key = `tlintake_${randomBytes(24).toString("base64url")}`;
  await db.insert(intakeCredentials).values({
    workspaceId: t.ws.id,
    projectId: (await mkProject(t)).id,
    teamId: t.team.id,
    label: `intake key ${t.sentinel}-${uniq()}`,
    keyHash: hashIntakeKey(key),
    keyLast4: key.slice(-4),
    createdBy: t.people.owner.id,
  });
  return key;
}

export async function mkProvider(workspaceId: string | null = null) {
  const [row] = await db
    .insert(authProviders)
    .values({
      workspaceId,
      key: `prov-${uniq()}`,
      type: "github",
      label: "Matrix provider",
      clientId: "client-id",
    })
    .returning();
  return row!;
}

let ghSeq = 9_000_000;
export async function mkGithub(t: Tenant, issueId: string) {
  const installationId = ++ghSeq + Math.floor(Math.random() * 1_000_000);
  const [inst] = await db
    .insert(githubInstallations)
    .values({ workspaceId: t.ws.id, installationId, accountLogin: `acct-${t.sentinel}` })
    .returning();
  const [repo] = await db
    .insert(githubRepos)
    .values({
      workspaceId: t.ws.id,
      installationId,
      repoId: installationId,
      fullName: `matrix/${t.sentinel}`,
      teamId: t.team.id,
      enabled: true,
    })
    .returning();
  const [link] = await db
    .insert(githubIssueLinks)
    .values({
      workspaceId: t.ws.id,
      repoId: repo!.id,
      ghIssueId: installationId,
      ghIssueNumber: 7,
      issueId,
    })
    .returning();
  return { installation: inst!, repo: repo!, link: link! };
}

export async function mkExternalRef(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(issueExternalRefs)
    .values({ workspaceId: t.ws.id, issueId, system: "linear", externalId: `ext-${t.sentinel}-${uniq()}` })
    .returning();
  return row!;
}

export async function mkKeyAlias(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(issueKeyAliases)
    .values({ workspaceId: t.ws.id, issueId, key: `OLD-${uniq()}` })
    .returning();
  return row!;
}

export async function mkPlanImport(t: Tenant, projectId: string) {
  const [row] = await db
    .insert(planImports)
    .values({
      workspaceId: t.ws.id,
      projectId,
      repo: `matrix/${t.sentinel}`,
      path: "docs/plans/matrix-plan.md",
      sha: "abc1234",
      title: `Plan ${t.sentinel}`,
      units: [{ id: "U1", title: `Unit ${t.sentinel}`, phase: null }],
    })
    .returning();
  return row!;
}

export async function mkRepoPlanSource(t: Tenant, repoId: string) {
  const [row] = await db
    .insert(repoPlanSources)
    .values({
      workspaceId: t.ws.id,
      repoId,
      path: "docs/plans/matrix-plan.md",
      kind: "plan",
      scope: "MX",
      title: `Plan ${t.sentinel}`,
    })
    .returning();
  return row!;
}

export async function mkSlackLink(t: Tenant, issueId: string) {
  const [row] = await db
    .insert(slackLinks)
    .values({ workspaceId: t.ws.id, issueId, channel: `C${uniq()}`, threadTs: `1700000000.${uniq()}` })
    .returning();
  return row!;
}

export async function mkVelocity(t: Tenant, cycleId: string) {
  const [row] = await db
    .insert(cycleVelocity)
    .values({ workspaceId: t.ws.id, teamId: t.team.id, cycleId, issueCount: 3, doneCount: 2 })
    .returning();
  return row!;
}

export async function mkOauthCode(t: Tenant, userId: string) {
  const [row] = await db
    .insert(oauthCodes)
    .values({
      codeHash: hashToken(`oauth-${uniq()}-${uniq()}`),
      purpose: "login",
      userId,
      workspaceId: t.ws.id,
      expiresAt: new Date(Date.now() + 600_000),
    })
    .returning();
  return row!;
}

export async function mkUsageDaily(t: Tenant) {
  const [row] = await db
    .insert(usageDaily)
    .values({ workspaceId: t.ws.id, day: "2026-10-10", seats: 3, agents: 1, agentRuns: 2, apiCalls: 40, storageBytes: 4096 })
    .returning();
  return row!;
}

export async function mkIssueLabel(issueId: string, labelId: string) {
  await db.insert(issueLabels).values({ issueId, labelId });
}

export async function mkNotification(t: Tenant, userId: string, issueId?: string) {
  const [row] = await db
    .insert(notifications)
    .values({
      workspaceId: t.ws.id,
      userId,
      kind: "assigned",
      issueId,
      actorType: "human",
      actorId: t.people.owner.id,
    })
    .returning();
  return row!;
}

export interface Entities {
  issue: Awaited<ReturnType<typeof mkIssue>>;
  triageIssue: Awaited<ReturnType<typeof mkIssue>>;
  reviewIssue: Awaited<ReturnType<typeof mkIssue>>;
  project: Awaited<ReturnType<typeof mkProject>>;
  milestone: Awaited<ReturnType<typeof mkMilestone>>;
  projectUpdate: Awaited<ReturnType<typeof mkProjectUpdate>>;
  cycle: Awaited<ReturnType<typeof mkCycle>>;
  label: Awaited<ReturnType<typeof mkLabel>>;
  comment: Awaited<ReturnType<typeof mkComment>>;
  event: Awaited<ReturnType<typeof mkEvent>>;
  view: Awaited<ReturnType<typeof mkView>>;
  endpoint: Awaited<ReturnType<typeof mkEndpoint>>;
  delivery: Awaited<ReturnType<typeof mkDelivery>>;
  dispatch: Awaited<ReturnType<typeof mkDispatch>>;
  dispatchEvent: Awaited<ReturnType<typeof mkDispatchEvent>>;
  agentSession: Awaited<ReturnType<typeof mkAgentSession>>;
  agentActivity: Awaited<ReturnType<typeof mkAgentActivity>>;
  suggestion: Awaited<ReturnType<typeof mkSuggestion>>;
  relation: Awaited<ReturnType<typeof mkRelation>>;
  workflow: Awaited<ReturnType<typeof mkWorkflow>>;
  invite: Awaited<ReturnType<typeof mkInvite>>;
  extraMember: Awaited<ReturnType<typeof mkMember>>;
  extraAgent: Awaited<ReturnType<typeof mkAgent>>;
  agentKey: Awaited<ReturnType<typeof mkAgentKey>>;
  token: Awaited<ReturnType<typeof mkToken>>;
  intakeCredential: Awaited<ReturnType<typeof mkIntakeCredential>>;
  github: Awaited<ReturnType<typeof mkGithub>>;
  externalRef: Awaited<ReturnType<typeof mkExternalRef>>;
  keyAlias: Awaited<ReturnType<typeof mkKeyAlias>>;
  slackLink: Awaited<ReturnType<typeof mkSlackLink>>;
  velocity: Awaited<ReturnType<typeof mkVelocity>>;
  oauthCode: Awaited<ReturnType<typeof mkOauthCode>>;
  oauthGrant: Awaited<ReturnType<typeof mkOauthGrant>>;
  notification: Awaited<ReturnType<typeof mkNotification>>;
  usage: Awaited<ReturnType<typeof mkUsageDaily>>;
  planImport: Awaited<ReturnType<typeof mkPlanImport>>;
  repoPlanSource: Awaited<ReturnType<typeof mkRepoPlanSource>>;
}

/** one row in every tenant-scoped table (except sessions: see newSession) */
export async function seedEntities(t: Tenant): Promise<Entities> {
  const project = await mkProject(t);
  const cycle = await mkCycle(t);
  const label = await mkLabel(t);
  const issue = await mkIssue(t, { projectId: project.id, cycleId: cycle.id, state: "in_progress" });
  const triageIssue = await mkIssue(t, { state: "triage" });
  const reviewIssue = await mkIssue(t, { state: "in_review" });
  await mkIssueLabel(issue.id, label.id);
  const endpoint = await mkEndpoint(t);
  await db.insert(glitchtipIntegrations).values({
    workspaceId: t.ws.id,
    tokenHash: `gt-hash-${t.sentinel}-0123456789abcdef`,
    tokenLast4: "abcd",
    projectMap: {},
  });
  await db.insert(glitchtipConnections).values({
    workspaceId: t.ws.id,
    baseUrl: `https://glitchtip.${t.sentinel}.example`,
    tokenEnc: `v1:enc-${t.sentinel}-0123456789abcdef`,
    tokenLast4: "cdef",
  });
  await db.insert(glitchtipProjectLinks).values({
    workspaceId: t.ws.id,
    projectId: project.id,
    orgSlug: "acme",
    projectSlug: "api",
  });
  await db.insert(glitchtipIssues).values({
    workspaceId: t.ws.id,
    projectId: project.id,
    glitchtipId: "101",
    title: `Error ${t.sentinel}`,
    link: `https://glitchtip.${t.sentinel}.example/acme/issues/101`,
  });
  await db
    .insert(intakeEvents)
    .values({ workspaceId: t.ws.id, provider: "matrix", issueId: issue.id });
  const dispatch = await mkDispatch(t, issue.id);
  const agentSession = await mkAgentSession(t, dispatch.id, issue.id);
  const comment = await mkComment(t, issue.id);
  const reporterHandle = await mkReporterHandle(t, issue.id);
  await mkReporterReplyDelivery(t, issue.id, reporterHandle.id, comment.id);
  await newSession(t, "owner"); // sessions row
  const github = await mkGithub(t, issue.id);
  return {
    issue,
    triageIssue,
    reviewIssue,
    project,
    milestone: await mkMilestone(t, project.id),
    projectUpdate: await mkProjectUpdate(t, project.id),
    cycle,
    label,
    comment,
    event: await mkEvent(t, issue.id),
    view: await mkView(t, t.people.owner.id),
    endpoint,
    delivery: await mkDelivery(t, endpoint.id),
    dispatch,
    dispatchEvent: await mkDispatchEvent(t, dispatch.id),
    agentSession,
    agentActivity: await mkAgentActivity(t, agentSession.id),
    suggestion: await mkSuggestion(t, issue.id),
    relation: await mkRelation(t, issue.id, reviewIssue.id),
    workflow: await mkWorkflow(t),
    invite: await mkInvite(t, t.people.owner.id),
    extraMember: await mkMember(t),
    extraAgent: await mkAgent(t),
    agentKey: await mkAgentKey(t, t.agent.id),
    token: await mkToken(t, t.people.owner.id),
    intakeCredential: await mkIntakeCredential(t, project.id),
    github,
    externalRef: await mkExternalRef(t, issue.id),
    keyAlias: await mkKeyAlias(t, issue.id),
    slackLink: await mkSlackLink(t, issue.id),
    velocity: await mkVelocity(t, cycle.id),
    oauthCode: await mkOauthCode(t, t.people.owner.id),
    oauthGrant: await mkOauthGrant(t, t.people.owner.id),
    notification: await mkNotification(t, t.people.owner.id, issue.id),
    usage: await mkUsageDaily(t),
    planImport: await mkPlanImport(t, project.id),
    repoPlanSource: await mkRepoPlanSource(t, github.repo.id),
  };
}
