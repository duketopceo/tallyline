import { z } from "zod";
import {
  agentActivityContentSchema,
  agentSignals,
  ISSUE_SOURCES,
  ISSUE_STATES,
  PRIORITIES,
  type AgentActivityContent,
  type IssueState,
  type Priority,
} from "@tallyline/types";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ApiError, TallylineClient } from "./client.js";

// ── API row shapes (only the fields tools read) ──────────────────────

interface InboxItem {
  kind: "mention" | "answer";
  id: string;
  issueKey: string;
  issueTitle: string;
  excerpt: string;
  createdAt: string;
}

interface IssueRow {
  id: string;
  key: string;
  number: number;
  title: string;
  description: string | null;
  state: IssueState;
  priority: Priority;
  estimate: number | null;
  dueDate: string | null;
  assigneeType: "human" | "agent" | null;
  assigneeId: string | null;
  creatorType: string;
  creatorId: string | null;
  projectId: string | null;
  milestoneId?: string | null;
  cycleId: string | null;
  parentId: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
  children?: { id: string; key: string; title: string }[];
  labels?: { id: string; name: string; color: string }[];
}

interface CommentRow {
  id: string;
  actorType: string;
  actorId: string | null;
  body: string;
  createdAt: string;
}

interface AgentRow {
  id: string;
  name: string;
  harness: string;
  capabilities: string[];
  skills?: string[];
}

interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
}

interface TeamRow {
  id: string;
  key: string;
  name: string;
  nextIssueNumber: number;
}

interface LabelRow {
  id: string;
  name: string;
  color: string;
}

interface ProjectRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  teamId: string | null;
}

interface ProjectFull extends ProjectRow {
  startDate: string | null;
  targetDate: string | null;
}

interface CycleRow {
  id: string;
  name: string | null;
  number: number;
  teamId: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

interface FeedEvent {
  id: string;
  action: string;
  actorType: string;
  actorId: string | null;
  actorName: string | null;
  issueKey: string | null;
  issueTitle: string | null;
  after: unknown;
  createdAt: string;
}

interface AgentSessionRow {
  id: string;
  workspaceId: string;
  dispatchId: string;
  issueId: string;
  agentId: string;
  status: string;
  plan: Record<string, unknown> | null;
  pullRequests: string[];
  lastActivityAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AgentActivityRow {
  id: number;
  sessionId: string;
  workspaceId: string;
  type: AgentActivityContent["type"];
  content: Record<string, unknown>;
  ephemeral: boolean;
  signal: string | null;
  actorType: string;
  actorId: string | null;
  createdAt: string;
}

// ── Slim views — tool outputs stay agent-token-friendly ──────────────

function slimIssue(i: IssueRow) {
  return {
    key: i.key,
    title: i.title,
    state: i.state,
    priority: i.priority,
    assigneeType: i.assigneeType,
    assigneeId: i.assigneeId,
    dueDate: i.dueDate,
    milestoneId: i.milestoneId ?? null,
    updatedAt: i.updatedAt,
  };
}

function fullIssue(i: IssueRow) {
  return {
    ...slimIssue(i),
    number: i.number,
    description: i.description,
    estimate: i.estimate,
    creatorType: i.creatorType,
    source: i.source,
    projectId: i.projectId,
    cycleId: i.cycleId,
    parentId: i.parentId,
    labels: (i.labels ?? []).map((l) => ({
      id: l.id,
      name: l.name,
      color: l.color,
    })),
    children: (i.children ?? []).map((ch) => ({ key: ch.key, title: ch.title })),
    createdAt: i.createdAt,
  };
}

function slimComment(c: CommentRow) {
  return {
    id: c.id,
    actorType: c.actorType,
    actorId: c.actorId,
    body: c.body,
    createdAt: c.createdAt,
  };
}

const PROJECT_STATUSES = [
  "backlog",
  "planned",
  "started",
  "paused",
  "completed",
  "canceled",
] as const;

function slimProject(p: ProjectFull) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    teamId: p.teamId,
    startDate: p.startDate,
    targetDate: p.targetDate,
  };
}

const repoFullName = z.string().regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);

interface RepoRow {
  id: string;
  fullName: string;
  projectId: string | null;
  enabled?: boolean;
  syncEnabled?: boolean;
  syncStatus?: string;
  lastSyncedSha?: string | null;
  syncedAt?: string | null;
  stale?: boolean;
  pendingShaPresent?: boolean;
  warningCount?: number;
  ownerAllowed?: boolean;
}

async function canonicalRepoName(client: TallylineClient, fullName: string): Promise<string> {
  const res = await client.apiGet<{ repos: RepoRow[] }>("/github/repos");
  const want = fullName.toLowerCase();
  const hit = res.repos.find((r) => r.fullName.toLowerCase() === want);
  if (!hit) throw new ToolError("NOT_FOUND", `repo '${fullName}' not linked`);
  return hit.fullName;
}

function slimRepo(r: RepoRow) {
  return {
    id: r.id,
    fullName: r.fullName,
    projectId: r.projectId,
    connected: r.enabled,
    syncEnabled: r.syncEnabled,
    syncStatus: r.syncStatus,
    lastSyncedSha: r.lastSyncedSha,
    syncedAt: r.syncedAt,
    stale: r.stale,
    pendingShaPresent: r.pendingShaPresent,
    warningCount: r.warningCount,
    ownerAllowed: r.ownerAllowed,
  };
}

// Import resolves its project by exact name, so two projects with one name
// make an import ambiguous. The API doesn't enforce it; the tools do.
async function assertProjectNameFree(
  client: TallylineClient,
  name: string,
  exceptId?: string,
): Promise<void> {
  const { projects } = await client.apiGet<{ projects: ProjectRow[] }>(
    "/projects",
  );
  const want = name.trim().toLowerCase();
  const clash = projects.find(
    (p) => p.id !== exceptId && p.name.trim().toLowerCase() === want,
  );
  if (clash) {
    throw new ToolError(
      "DUPLICATE_NAME",
      `a project named '${clash.name}' already exists (id ${clash.id})`,
    );
  }
}

// ── Errors ───────────────────────────────────────────────────────────

/** A client-side tool failure that maps onto the API's error envelope. */
export class ToolError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ToolError";
  }
}

function errorResult(
  code: string,
  message: string,
  extra?: Record<string, unknown>,
): CallToolResult {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify({ error: { code, message }, ...extra }),
      },
    ],
  };
}

function okResult(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

// ── Tool definition plumbing ─────────────────────────────────────────

type ZodShape = Record<string, z.ZodType>;

type ArgsOf<S extends ZodShape> = { [K in keyof S]: z.infer<S[K]> };

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: ZodShape;
  readOnly?: boolean;
  /** Validates raw args against inputSchema, then invokes the handler. */
  call: (
    rawArgs: unknown,
    client: TallylineClient,
  ) => Promise<Record<string, unknown>>;
}

function defineTool<S extends ZodShape>(def: {
  name: string;
  description: string;
  inputSchema: S;
  readOnly?: boolean;
  handler: (args: ArgsOf<S>, client: TallylineClient) => Promise<Record<string, unknown>>;
}): ToolDef {
  const schema = z.object(def.inputSchema);
  return {
    ...def,
    call: (rawArgs, client) =>
      def.handler(schema.parse(rawArgs) as ArgsOf<S>, client),
  };
}

/**
 * Runs one tool handler: parses args against the input schema (same as the
 * SDK does at the protocol layer), maps API/local errors onto the
 * `{error:{code,message}}` envelope. Never throws — a tool error is a
 * result, not a server crash.
 */
export async function executeTool(
  def: ToolDef,
  args: unknown,
  client: TallylineClient,
): Promise<CallToolResult> {
  try {
    return okResult(await def.call(args, client));
  } catch (err) {
    if (err instanceof ApiError) {
      // a stale import carries the fresh diff to review before applying again
      const diff =
        err.code === "STALE_DIFF"
          ? (err.details as { diff?: unknown } | undefined)?.diff
          : undefined;
      return errorResult(
        err.code,
        err.message,
        diff === undefined ? undefined : { diff },
      );
    }
    if (err instanceof ToolError) {
      return errorResult(err.code, err.message);
    }
    if (err instanceof z.ZodError) {
      return errorResult("BAD_INPUT", z.prettifyError(err));
    }
    return errorResult(
      "INTERNAL",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ── Tools ────────────────────────────────────────────────────────────

const uuid = z.uuid();

const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
  none: 4,
};

export const toolDefs: ToolDef[] = [
  defineTool({
    name: "whoami",
    description:
      "Resolve the configured credential to an identity — type (agent|human), id, name, scopes. Agents use this to find their assignee id.",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => ({ ...(await client.whoami()) }),
  }),

  defineTool({
    name: "list_issues",
    description:
      "List issues in the workspace. Filters: state/priority (arrays), team key, assignee id, cycle id, milestone id, label id (the `hitl` label marks work only a human can do; find its id with list_labels), source, text search over title, description, key and comments. Cursor-paginated.",
    inputSchema: {
      state: z.array(z.enum(ISSUE_STATES)).optional(),
      priority: z.array(z.enum(PRIORITIES)).optional(),
      team: z.string().optional(),
      assignee: uuid.optional(),
      cycle: uuid.optional(),
      milestone: uuid.optional(),
      label: uuid.optional(),
      source: z.enum(ISSUE_SOURCES).optional(),
      search: z.string().max(200).optional(),
      cursor: z.string().optional(),
      limit: z.number().int().min(1).max(200).optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const res = await client.apiGet<{
        issues: IssueRow[];
        nextCursor: string | null;
      }>("/issues", {
        state: args.state?.join(","),
        priority: args.priority?.join(","),
        team: args.team,
        assignee: args.assignee,
        cycle: args.cycle,
        milestone: args.milestone,
        label: args.label,
        source: args.source,
        search: args.search,
        cursor: args.cursor,
        limit: args.limit,
      });
      return {
        issues: res.issues.map(slimIssue),
        nextCursor: res.nextCursor,
      };
    },
  }),

  defineTool({
    name: "ready",
    description:
      "List issues ready to work — state 'todo', not blocked by an unfinished issue, ordered by priority (urgent first, then oldest). `mine` restricts to issues assigned to you.",
    inputSchema: {
      mine: z.boolean().optional(),
      team: z.string().optional(),
      limit: z.number().int().min(1).max(200).optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const assignee = args.mine ? (await client.whoami()).id : undefined;
      const res = await client.apiGet<{
        issues: IssueRow[];
        nextCursor: string | null;
      }>("/issues", {
        state: "todo",
        team: args.team,
        assignee,
        unblocked: "true",
        limit: 200,
      });
      const ordered = res.issues
        .slice()
        .sort(
          (a, b) =>
            PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
            Date.parse(a.createdAt) - Date.parse(b.createdAt),
        )
        .slice(0, args.limit ?? 20);
      return { issues: ordered.map(slimIssue) };
    },
  }),

  defineTool({
    name: "inbox",
    description:
      "What is waiting for you in one call. `waiting`: open issues assigned to you or delegated to you ('todo' or 'in_progress'), not blocked by an unfinished issue, urgent first. `mentions`: comments that @-mentioned you, and `answers`: human replies to your questions on your sessions, both newer than your last `ack` (oldest first, agent keys only). Call `ack` with the last item's createdAt once handled.",
    inputSchema: { limit: z.number().int().min(1).max(200).optional() },
    readOnly: true,
    handler: async (args, client) => {
      const me = await client.whoami();
      const base = { state: "todo,in_progress", unblocked: "true", limit: 200 };
      // mentions and answered questions are an agent-only feed (U20); fetched
      // alongside the issue lists, not after them
      const feedPromise =
        me.type === "agent"
          ? client.apiGet<{ items: InboxItem[]; ackedAt: string | null }>(
              "/agent-inbox",
              { limit: args.limit ?? 20 },
            )
          : Promise.resolve({ items: [] as InboxItem[], ackedAt: null });
      const [assigned, delegated, feed] = await Promise.all([
        client.apiGet<{ issues: IssueRow[] }>("/issues", { ...base, assignee: me.id }),
        me.type === "agent"
          ? client.apiGet<{ issues: IssueRow[] }>("/issues", { ...base, delegate: me.id })
          : Promise.resolve({ issues: [] as IssueRow[] }),
        feedPromise,
      ]);
      const byKey = new Map<string, IssueRow>();
      for (const i of [...assigned.issues, ...delegated.issues]) byKey.set(i.key, i);
      const waiting = [...byKey.values()]
        .sort(
          (a, b) =>
            PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
            Date.parse(a.createdAt) - Date.parse(b.createdAt),
        )
        .slice(0, args.limit ?? 20);
      return {
        waiting: waiting.map(slimIssue),
        mentions: feed.items.filter((i) => i.kind === "mention"),
        answers: feed.items.filter((i) => i.kind === "answer"),
        ackedAt: feed.ackedAt,
      };
    },
  }),

  defineTool({
    name: "ack",
    description:
      "Acknowledge inbox mentions and answers up to `through` (an ISO time, usually the createdAt of the last item you handled). They stop appearing in `inbox`; the mark only moves forward. Agent keys only.",
    inputSchema: { through: z.string().datetime() },
    readOnly: false,
    handler: async (args, client) =>
      client.apiPost<{ ackedAt: string }>("/agent-inbox/ack", { through: args.through }),
  }),

  defineTool({
    name: "relate_issues",
    description:
      "Link two issues. relationType 'blocks' means `key` blocks `targetKey` (the target leaves 'ready' and 'inbox' until `key` is done or canceled); 'related' and 'duplicate' are the other types. Cycles in blocks are refused.",
    inputSchema: {
      key: z.string(),
      targetKey: z.string(),
      relationType: z.enum(["blocks", "related", "duplicate"]),
    },
    handler: async (args, client) => {
      const res = await client.apiPost<{ relation?: unknown }>(
        `/issues/${encodeURIComponent(args.key)}/relations`,
        { targetKey: args.targetKey, relationType: args.relationType },
      );
      return res;
    },
  }),

  defineTool({
    name: "get_issue",
    description:
      "Fetch one issue by key (e.g. ENG-1) — full view including labels and child keys. Set includeComments to append the comment thread.",
    inputSchema: {
      key: z.string(),
      includeComments: z.boolean().optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const issue = await client.apiGet<IssueRow>(
        `/issues/${encodeURIComponent(args.key)}`,
      );
      const out: Record<string, unknown> = fullIssue(issue);
      if (args.includeComments) {
        const res = await client.apiGet<{ comments: CommentRow[] }>(
          `/issues/${encodeURIComponent(args.key)}/comments`,
        );
        out.comments = res.comments.map(slimComment);
      }
      return out;
    },
  }),

  defineTool({
    name: "suggest_sub_issues",
    description:
      "Ask the workspace's AI provider to break an issue into up to 8 sub-issues ({title, description}). Suggestions only: nothing is created. Create the ones worth doing with create_issue and parentId. Counts against the workspace's monthly AI limit; fails with LLM_DISABLED when no provider is connected. Needs write scope.",
    inputSchema: { key: z.string() },
    handler: async (args, client) =>
      client.apiPost(`/issues/${encodeURIComponent(args.key)}/breakdown-suggest`, {}),
  }),

  defineTool({
    name: "draft_pr_brief",
    description:
      "Ask the workspace's AI provider for a pull-request description for an issue: Markdown with Summary, Changes and Testing, ending in 'Closes KEY'. Returns {brief}; nothing is posted. Edit it to match the code you actually changed. Counts against the workspace's monthly AI limit; fails with LLM_DISABLED when no provider is connected. Needs write scope.",
    inputSchema: { key: z.string() },
    handler: async (args, client) =>
      client.apiPost(`/issues/${encodeURIComponent(args.key)}/pr-brief`, {}),
  }),

  defineTool({
    name: "create_issue",
    description:
      "Create an issue. State may be 'triage' or 'backlog' (default backlog). teamKey picks the team (defaults to the workspace's first). To assign, pass assigneeType AND assigneeId together.",
    inputSchema: {
      title: z.string().min(1).max(500),
      description: z.string().max(50_000).optional(),
      state: z.enum(["triage", "backlog"]).optional(),
      priority: z.enum(PRIORITIES).optional(),
      teamKey: z.string().min(1).max(6).optional(),
      assigneeType: z.enum(["human", "agent"]).optional(),
      assigneeId: uuid.optional(),
      labelIds: z.array(uuid).max(10).optional(),
      projectId: uuid.optional(),
      milestoneId: uuid.optional(),
      cycleId: uuid.optional(),
      parentId: uuid.optional(),
    },
    handler: async (args, client) => {
      if (args.assigneeId !== undefined && args.assigneeType === undefined) {
        throw new ToolError(
          "BAD_INPUT",
          "assigneeType is required when assigneeId is set",
        );
      }
      const issue = await client.apiPost<IssueRow>("/issues", {
        title: args.title,
        description: args.description,
        state: args.state,
        priority: args.priority,
        teamKey: args.teamKey,
        assigneeType: args.assigneeType,
        assigneeId: args.assigneeId,
        labelIds: args.labelIds,
        projectId: args.projectId,
        milestoneId: args.milestoneId,
        cycleId: args.cycleId,
        parentId: args.parentId,
        // agent-authored issues are marked with provenance source 'api'
        source: "api",
      });
      return slimIssue(issue);
    },
  }),

  defineTool({
    name: "update_issue",
    description:
      "Patch an issue by key — title, description, state (state machine enforced), priority, estimate, dueDate, assignee, cycle, project, milestone (must belong to the issue's project), parent. Pass null to clear nullable fields.",
    inputSchema: {
      key: z.string(),
      title: z.string().min(1).max(500).optional(),
      description: z.string().max(50_000).nullable().optional(),
      state: z.enum(ISSUE_STATES).optional(),
      priority: z.enum(PRIORITIES).optional(),
      estimate: z.number().int().nonnegative().nullable().optional(),
      dueDate: z.iso.datetime().nullable().optional(),
      assigneeType: z.enum(["human", "agent"]).nullable().optional(),
      assigneeId: uuid.nullable().optional(),
      cycleId: uuid.nullable().optional(),
      projectId: uuid.nullable().optional(),
      milestoneId: uuid.nullable().optional(),
      parentId: uuid.nullable().optional(),
    },
    handler: async (args, client) => {
      const { key, ...fields } = args;
      if (args.assigneeId && args.assigneeType === undefined) {
        throw new ToolError(
          "BAD_INPUT",
          "assigneeType is required when assigning (assigneeId set)",
        );
      }
      const issue = await client.apiPatch<IssueRow>(
        `/issues/${encodeURIComponent(key)}`,
        fields,
      );
      return slimIssue(issue);
    },
  }),

  defineTool({
    name: "triage_issue",
    description:
      "Accept (→ backlog) or decline (→ canceled) an issue sitting in 'triage'. Only valid while the issue is in triage.",
    inputSchema: {
      key: z.string(),
      action: z.enum(["accept", "decline"]),
    },
    handler: async (args, client) => {
      const issue = await client.apiPost<IssueRow>(
        `/issues/${encodeURIComponent(args.key)}/triage`,
        { action: args.action },
      );
      return slimIssue(issue);
    },
  }),

  defineTool({
    name: "comment",
    description:
      "Add a comment to an issue by key. Authored as the credential's identity — agent keys post as the agent.",
    inputSchema: {
      key: z.string(),
      body: z.string().min(1).max(50_000),
    },
    handler: async (args, client) => {
      const comment = await client.apiPost<CommentRow>(
        `/issues/${encodeURIComponent(args.key)}/comments`,
        { body: args.body },
      );
      return { issueKey: args.key, ...slimComment(comment) };
    },
  }),

  defineTool({
    name: "claim",
    description:
      "Claim an issue for yourself — assigns it to the credential's identity and moves it to 'in_progress' (hops via 'todo' from 'backlog'). Issues in 'triage' must be accepted via triage_issue first; terminal issues cannot be claimed.",
    inputSchema: { key: z.string() },
    handler: async (args, client) => {
      const key = encodeURIComponent(args.key);
      const [issue, me] = await Promise.all([
        client.apiGet<IssueRow>(`/issues/${key}`),
        client.whoami(),
      ]);

      const hops: Partial<Record<IssueState, IssueState[]>> = {
        backlog: ["todo", "in_progress"],
        todo: ["in_progress"],
        in_progress: [],
        // sending a review item back is a human decision (PLAN-056); the API
        // refuses it for agent credentials, so do not offer the hop to them
        ...(me.type === "agent" ? {} : { in_review: ["in_progress"] as IssueState[] }),
      };
      const path = hops[issue.state];
      if (path === undefined) {
        throw new ToolError(
          "INVALID_STATE",
          issue.state === "triage"
            ? `${issue.key} is in triage — accept it with triage_issue before claiming`
            : `cannot claim ${issue.key} from state '${issue.state}'`,
        );
      }

      const assignee = { assigneeType: me.type, assigneeId: me.id };
      let updated: IssueRow;
      if (path.length === 0) {
        updated = await client.apiPatch<IssueRow>(`/issues/${key}`, assignee);
      } else {
        updated = await client.apiPatch<IssueRow>(`/issues/${key}`, {
          ...assignee,
          state: path[0]!,
        });
        for (const state of path.slice(1)) {
          updated = await client.apiPatch<IssueRow>(`/issues/${key}`, {
            state,
          });
        }
      }
      return { ...slimIssue(updated), claimedBy: me.name };
    },
  }),

  defineTool({
    name: "list_agents",
    description: "List registered agent identities in the workspace.",
    inputSchema: {
      skill: z.string().optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const res = await client.apiGet<{ agents: AgentRow[] }>(
        "/agents",
        args.skill ? { skill: args.skill } : undefined,
      );
      return {
        agents: res.agents.map((a) => ({
          id: a.id,
          name: a.name,
          harness: a.harness,
          capabilities: a.capabilities,
          skills: a.skills ?? [],
        })),
      };
    },
  }),

  defineTool({
    name: "list_teams",
    description: "List teams in the workspace (key, name).",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => {
      const res = await client.apiGet<{ teams: TeamRow[] }>("/teams");
      return {
        teams: res.teams.map((t) => ({
          id: t.id,
          key: t.key,
          name: t.name,
        })),
      };
    },
  }),

  defineTool({
    name: "create_team",
    description:
      "Create a team. key is 1-6 chars, uppercase letters/digits starting with a letter (it prefixes issue keys, e.g. KATE-12); a duplicate key is refused with CONFLICT. Needs write scope.",
    inputSchema: {
      key: z
        .string()
        .min(1)
        .max(6)
        .regex(/^[A-Z][A-Z0-9]*$/),
      name: z.string().min(1).max(120),
      rolloverBehavior: z.enum(["next_cycle", "backlog"]).optional(),
    },
    handler: async (args, client) => {
      const t = await client.apiPost<TeamRow>("/teams", args);
      return { id: t.id, key: t.key, name: t.name };
    },
  }),

  defineTool({
    name: "list_members",
    description:
      "List human members of the workspace (name, email, role) — assignee resolution for issues.",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => {
      const res = await client.apiGet<{ members: MemberRow[] }>("/members");
      return {
        members: res.members.map((m) => ({
          id: m.id,
          userId: m.userId,
          name: m.name,
          email: m.email,
          role: m.role,
        })),
      };
    },
  }),

  defineTool({
    name: "list_labels",
    description: "List issue labels in the workspace (id, name, color).",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => {
      const res = await client.apiGet<{ labels: LabelRow[] }>("/labels");
      return {
        labels: res.labels.map((l) => ({
          id: l.id,
          name: l.name,
          color: l.color,
        })),
      };
    },
  }),

  defineTool({
    name: "list_projects",
    description: "List projects in the workspace (id, name, status).",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => {
      const res = await client.apiGet<{ projects: ProjectRow[] }>("/projects");
      return {
        projects: res.projects.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          teamId: p.teamId,
        })),
      };
    },
  }),

  defineTool({
    name: "create_project",
    description:
      "Create a project. Names are unique (case-insensitive) because plan import finds its project by name; a duplicate is refused with DUPLICATE_NAME. teamKey ties it to a team.",
    inputSchema: {
      name: z.string().min(1).max(200),
      description: z.string().max(10_000).optional(),
      status: z.enum(PROJECT_STATUSES).optional(),
      teamKey: z.string().min(1).max(6).optional(),
      startDate: z.iso.datetime().optional(),
      targetDate: z.iso.datetime().optional(),
    },
    handler: async (args, client) => {
      await assertProjectNameFree(client, args.name);
      return slimProject(await client.apiPost<ProjectFull>("/projects", args));
    },
  }),

  defineTool({
    name: "update_project",
    description:
      "Patch a project by id: name (must stay unique), description, status, startDate, targetDate. Pass null to clear description or dates.",
    inputSchema: {
      id: uuid,
      name: z.string().min(1).max(200).optional(),
      description: z.string().max(10_000).nullable().optional(),
      status: z.enum(PROJECT_STATUSES).optional(),
      startDate: z.iso.datetime().nullable().optional(),
      targetDate: z.iso.datetime().nullable().optional(),
    },
    handler: async (args, client) => {
      const { id, ...fields } = args;
      if (fields.name !== undefined) {
        await assertProjectNameFree(client, fields.name, id);
      }
      return slimProject(
        await client.apiPatch<ProjectFull>(
          `/projects/${encodeURIComponent(id)}`,
          fields,
        ),
      );
    },
  }),

  defineTool({
    name: "draft_project_update",
    description:
      "Draft the next status update for a project from the event log since its last update: issues done, opened, blocked, milestone progress and a suggested health (on_track, at_risk, off_track). Read-only and model-free: nothing is saved. Edit it, then post it with post_project_update (a human approves the real one).",
    inputSchema: { projectId: uuid },
    readOnly: true,
    handler: async (args, client) =>
      client.apiGet(`/projects/${encodeURIComponent(args.projectId)}/update-draft`),
  }),

  defineTool({
    name: "list_project_errors",
    description:
      "A project's production errors from its mapped GlitchTip project: open count, sync status (ok, rate_limited, unreachable, ...), whether the cache is stale, and the errors themselves (title, level, event count, people affected, last seen, GlitchTip link). Read from Tallyline's cache, so it is fast and still works when GlitchTip is down; `mapped: false` means the project has no GlitchTip mapping. status defaults to unresolved.",
    inputSchema: {
      projectId: uuid,
      status: z.enum(["unresolved", "resolved", "all"]).optional(),
      limit: z.number().int().min(1).max(100).optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const id = encodeURIComponent(args.projectId);
      const { errors } = await client.apiGet<{ errors: Record<string, unknown> & { recent?: unknown } }>(
        `/projects/${id}/glitchtip`,
      );
      const { recent: _recent, ...health } = errors;
      if (!errors.mapped) return { ...health, issues: [] };
      const q = new URLSearchParams();
      q.set("status", args.status ?? "unresolved");
      if (args.limit !== undefined) q.set("limit", String(args.limit));
      const { issues } = await client.apiGet<{ issues: unknown[] }>(`/projects/${id}/glitchtip/issues?${q}`);
      return { ...health, issues };
    },
  }),

  defineTool({
    name: "get_project_error",
    description:
      "One production error of a project: counts, level, culprit, GlitchTip link, the ticket filed from it if any, and its latest event (exception type and message, top stack frames, tags; user and request data are never included). errorId is the GlitchTip issue id or the id from list_project_errors. If GlitchTip is unreachable the last cached event is returned with eventStatus saying why.",
    inputSchema: { projectId: uuid, errorId: z.string().min(1).max(64) },
    readOnly: true,
    handler: async (args, client) => {
      const { issue } = await client.apiGet<{ issue: Record<string, unknown> }>(
        `/projects/${encodeURIComponent(args.projectId)}/glitchtip/issues/${encodeURIComponent(args.errorId)}`,
      );
      return issue;
    },
  }),

  defineTool({
    name: "post_project_update",
    description:
      "Post a dated status update on a project: health (on_track, at_risk, off_track) and a markdown body. The update is recorded as authored by your credential. Needs write scope.",
    inputSchema: {
      projectId: uuid,
      health: z.enum(["on_track", "at_risk", "off_track"]),
      body: z.string().min(1).max(20_000),
    },
    handler: async (args, client) => {
      const { projectId, ...fields } = args;
      return client.apiPost(`/projects/${encodeURIComponent(projectId)}/updates`, fields);
    },
  }),

  defineTool({
    name: "import_plan",
    description:
      "Import a ce-plan markdown file as issues in a project. mode defaults to 'dry_run': nothing is written and the result is a diff (counts, per-unit create/update/unchanged/ambiguous/invalid, warnings) plus a diffHash. Show the diff to the human. To write, call again with the same inputs, mode 'apply' and that diffHash; a diff that changed since returns STALE_DIFF with the new diff (review it, then apply with its hash). Fix 'ambiguous' units by passing resolutions {\"KP-U12\": \"TLY-34\"}. Needs write scope. Agents cannot write historical done/in-progress state, so there is no evidence input here.",
    inputSchema: {
      project: z.string().min(1).max(200),
      scope: z.string().regex(/^[A-Z][A-Z0-9]{0,7}$/),
      repo: repoFullName,
      path: z.string().min(1).max(300),
      sha: z.string().regex(/^[0-9a-f]{7,40}$/i),
      url: z.url().max(500).optional(),
      markdown: z.string().min(1).max(1_000_000),
      teamKey: z.string().min(1).max(8).optional(),
      resolutions: z.record(z.string(), z.string()).optional(),
      mode: z.enum(["dry_run", "apply"]).default("dry_run"),
      diffHash: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
    },
    handler: (args, client) =>
      client.apiPost<Record<string, unknown>>("/import/plan", {
        project: args.project,
        teamKey: args.teamKey,
        plan: {
          scope: args.scope,
          source: {
            repo: args.repo,
            path: args.path,
            sha: args.sha,
            url: args.url,
          },
          markdown: args.markdown,
        },
        resolutions: args.resolutions,
        mode: args.mode,
        diffHash: args.diffHash,
      }),
  }),

  defineTool({
    name: "list_repos",
    description:
      "List GitHub repos connected to the workspace with their roadmap sync state: id (the repoId for get_repo_status), fullName, projectId, syncEnabled, syncStatus, lastSyncedSha, syncedAt, stale, pendingShaPresent, warningCount, ownerAllowed (only allowed owners can be synced). Read-only.",
    inputSchema: {},
    readOnly: true,
    handler: async (_args, client) => {
      const res = await client.apiGet<{ repos: RepoRow[] }>("/github/repos");
      return { repos: res.repos.map(slimRepo) };
    },
  }),

  defineTool({
    name: "get_repo_status",
    description:
      "Roadmap sync status of one repo, by fullName ('owner/repo') or repoId (from list_repos): state, last synced sha, stale, error code, bound project, and per-plan done/total for units and requirements with parse warnings. detail 'summary' (default) is compact; 'items' adds every item with its issue key, state and evidence (plan_status, checkbox, merged_pr, none). Read-only.",
    inputSchema: {
      fullName: repoFullName.optional(),
      repoId: uuid.optional(),
      detail: z.enum(["summary", "items"]).default("summary"),
    },
    readOnly: true,
    handler: async (args, client) => {
      if (!args.fullName === !args.repoId) {
        throw new ToolError("BAD_INPUT", "pass exactly one of fullName or repoId");
      }
      let id = args.repoId;
      if (!id) {
        const res = await client.apiGet<{ repos: RepoRow[] }>("/github/repos");
        const want = args.fullName!.toLowerCase();
        const hit = res.repos.find((r) => r.fullName.toLowerCase() === want);
        if (!hit) {
          throw new ToolError("NOT_FOUND", `repo '${args.fullName}' not linked`);
        }
        id = hit.id;
      }
      return client.apiGet<Record<string, unknown>>(
        `/github/repos/${encodeURIComponent(id)}/status`,
        { detail: args.detail },
      );
    },
  }),

  defineTool({
    name: "enable_repo_sync",
    description:
      "Enable (or disable with enabled=false) one-way roadmap sync from a repo's docs/plans/*.md and ROADMAP.md into Tallyline. mode defaults to 'dry_run': nothing is written and the result previews the change. mode 'apply' is owner/admin human only and refused for agent keys with FORBIDDEN_ROLE; the repo owner must be on the workspace allowed-owner list (OWNER_NOT_ALLOWED). Synced issues are repo-owned: state, title, description and milestone edits are refused with REPO_OWNED, so edit the repo file instead.",
    inputSchema: {
      fullName: repoFullName,
      enabled: z.boolean().default(true),
      mode: z.enum(["dry_run", "apply"]).default("dry_run"),
    },
    handler: async (args, client) =>
      client.apiPost<Record<string, unknown>>("/github/repos/sync", {
        fullName: await canonicalRepoName(client, args.fullName),
        enabled: args.enabled,
        mode: args.mode,
      }),
  }),

  defineTool({
    name: "link_repo_project",
    description:
      "Bind a connected repo to a project so its synced issues land there, or pass projectId null to unbind. Owner/admin only (FORBIDDEN_ROLE otherwise).",
    inputSchema: {
      fullName: repoFullName,
      projectId: uuid.nullable(),
    },
    handler: async (args, client) =>
      slimRepo(
        await client.apiPost<RepoRow>("/github/repos/project", {
          fullName: await canonicalRepoName(client, args.fullName),
          projectId: args.projectId,
        }),
      ),
  }),

  defineTool({
    name: "resync_repo",
    description:
      "Queue a sync of a sync-enabled repo on the next sweep tick (within about a minute). Coalesces with a run in flight and with a request in the last 60 seconds: the result says queued true or false and coalesced in_flight, recent or null. SYNC_DISABLED when sync is not enabled. Needs write scope.",
    inputSchema: { fullName: repoFullName },
    handler: async (args, client) =>
      client.apiPost<Record<string, unknown>>("/github/repos/resync", {
        fullName: await canonicalRepoName(client, args.fullName),
      }),
  }),

  defineTool({
    name: "list_cycles",
    description:
      "List cycles in the workspace. Filter by team key, or `active` for the team's flagged current cycle.",
    inputSchema: {
      team: z.string().optional(),
      active: z.boolean().optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const res = await client.apiGet<{ cycles: CycleRow[] }>("/cycles", {
        team: args.team,
        active: args.active,
      });
      return {
        cycles: res.cycles.map((c) => ({
          id: c.id,
          name: c.name,
          number: c.number,
          teamId: c.teamId,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          isActive: c.isActive,
        })),
      };
    },
  }),

  defineTool({
    name: "create_cycle",
    description:
      "Create a cycle for a team (a dated work window). Teams with the weekly auto-schedule on get cycles created for them; use this for a one-off or custom window. The new cycle is inactive unless isActive is true.",
    inputSchema: {
      teamKey: z.string().min(1).max(6),
      name: z.string().max(120).optional(),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      isActive: z.boolean().optional(),
    },
    handler: async (args, client) => {
      const c = await client.apiPost<CycleRow>("/cycles", args);
      return {
        id: c.id,
        name: c.name,
        number: c.number,
        teamId: c.teamId,
        startsAt: c.startsAt,
        endsAt: c.endsAt,
        isActive: c.isActive,
      };
    },
  }),

  defineTool({
    name: "assign_cycle",
    description:
      "Assign issues (by key) to a cycle, or pass cycleId null to take them out of their cycle. The cycle must belong to the issue's own team and workspace. Stops at the first refusal; keys before it stay assigned.",
    inputSchema: {
      keys: z.array(z.string()).min(1).max(50),
      cycleId: uuid.nullable(),
    },
    handler: async (args, client) => {
      const assigned: string[] = [];
      for (const key of args.keys) {
        await client.apiPatch<IssueRow>(`/issues/${encodeURIComponent(key)}`, {
          cycleId: args.cycleId,
        });
        assigned.push(key);
      }
      return { assigned, cycleId: args.cycleId };
    },
  }),

  defineTool({
    name: "list_events",
    description:
      "Workspace activity feed — newest first, cursor-paginated. Each event carries action, actor name, and the issue key/title it touched.",
    inputSchema: {
      limit: z.number().int().min(1).max(200).optional(),
      cursor: z.string().optional(),
    },
    readOnly: true,
    handler: async (args, client) => {
      const res = await client.apiGet<{
        events: FeedEvent[];
        nextCursor: string | null;
      }>("/events", { limit: args.limit, cursor: args.cursor });
      return {
        events: res.events.map((e) => ({
          id: e.id,
          action: e.action,
          actorType: e.actorType,
          actorName: e.actorName,
          issueKey: e.issueKey,
          issueTitle: e.issueTitle,
          after: e.after,
          createdAt: e.createdAt,
        })),
        nextCursor: res.nextCursor,
      };
    },
  }),

  defineTool({
    name: "session_get",
    description:
      "Fetch an agent session by id along with its typed activity log.",
    inputSchema: {
      id: uuid,
    },
    readOnly: true,
    handler: async (args, client) => {
      const res = await client.apiGet<{
        session: AgentSessionRow;
        activities: AgentActivityRow[];
      }>(`/agent-sessions/${encodeURIComponent(args.id)}`);
      return {
        session: res.session,
        activities: res.activities,
      };
    },
  }),

  defineTool({
    name: "session_post_activity",
    description:
      "Post a typed activity (thought, action, elicitation, response, error, prompt) to an agent session. Agents use thought to acknowledge within 10s, elicitation to ask for input, and response with final=true to complete.",
    inputSchema: {
      id: uuid,
      content: agentActivityContentSchema,
      ephemeral: z.boolean().optional(),
      signal: z.enum(agentSignals).optional(),
    },
    handler: async (args, client) => {
      const res = await client.apiPost<{
        session: AgentSessionRow;
        activity: AgentActivityRow;
      }>(`/agent-sessions/${encodeURIComponent(args.id)}/activities`, {
        content: args.content,
        ...(args.ephemeral !== undefined ? { ephemeral: args.ephemeral } : {}),
        ...(args.signal !== undefined ? { signal: args.signal } : {}),
      });
      return {
        session: res.session,
        activity: res.activity,
      };
    },
  }),

  defineTool({
    name: "session_elicit",
    description:
      "Ask a human for input on an agent session — posts an 'elicitation' activity, transitions the session to 'awaitingInput', and mirrors the question onto the issue comment thread.",
    inputSchema: {
      id: uuid,
      body: z.string().min(1).max(4000),
    },
    handler: async (args, client) => {
      const res = await client.apiPost<{
        session: AgentSessionRow;
        activity: AgentActivityRow;
      }>(`/agent-sessions/${encodeURIComponent(args.id)}/activities`, {
        content: { type: "elicitation", body: args.body },
      });
      return {
        session: res.session,
        activity: res.activity,
      };
    },
  }),

  defineTool({
    name: "session_reply",
    description:
      "Reply to an agent session awaiting input — posts a 'prompt' activity and resumes the session to 'active'.",
    inputSchema: {
      id: uuid,
      body: z.string().min(1).max(4000),
    },
    handler: async (args, client) => {
      const res = await client.apiPost<{
        session: AgentSessionRow;
        activity: AgentActivityRow;
      }>(`/agent-sessions/${encodeURIComponent(args.id)}/activities`, {
        content: { type: "prompt", body: args.body },
      });
      return {
        session: res.session,
        activity: res.activity,
      };
    },
  }),
];

export const toolsByName = new Map(toolDefs.map((d) => [d.name, d]));

/** Invoke a tool by name — used by tests and the in-process path. */
export function runTool(
  name: string,
  args: Record<string, unknown>,
  client: TallylineClient,
): Promise<CallToolResult> {
  const def = toolsByName.get(name);
  if (!def) return Promise.resolve(errorResult("UNKNOWN_TOOL", `unknown tool '${name}'`));
  return executeTool(def, args, client);
}
