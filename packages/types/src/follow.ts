import { z } from "zod";
import { agentSessionStatuses } from "./agent-session.js";

// Follow screen read model (Design v1, KTD6, KTD8, KTD13). Types and Zod
// schemas only: the API (U7) implements them and the web mocks (U2) are
// validated against them. Hyphenated values (no-repo, no-checks) are the wire
// spelling for endpoint and CI states.

export const followUnitStates = [
  "triage",
  "queued",
  "running",
  "in_review",
  "done",
  "dropped",
  "not_imported",
  "removed_from_plan",
] as const;
export type FollowUnitState = (typeof followUnitStates)[number];

export const followRunGroups = ["pinned", "live", "recent"] as const;
export type FollowRunGroup = (typeof followRunGroups)[number];

export const followCiStates = [
  "passing",
  "failing",
  "pending",
  "no-checks",
  "unavailable",
  "error",
] as const;
export type FollowCiState = (typeof followCiStates)[number];

export const followCiEndpointStates = ["ok", "no-repo", "error"] as const;
export type FollowCiEndpointState = (typeof followCiEndpointStates)[number];

const isoTime = z.string().datetime();

export const followUnitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  state: z.enum(followUnitStates),
  issueKey: z.string().nullable(),
  phase: z.string().nullable(),
  liveRunId: z.string().nullable(),
  movedTo: z.string().nullable(),
});
export type FollowUnit = z.infer<typeof followUnitSchema>;

export const followPlanSchema = z.object({
  path: z.string().min(1),
  title: z.string().min(1),
  repo: z.string().min(1),
  /** newest plan_imports row for this path; null for plans imported before the record existed */
  latestImport: z.object({ sha: z.string().min(7).max(40), importedAt: isoTime }).nullable(),
  units: z.array(followUnitSchema),
});
export type FollowPlan = z.infer<typeof followPlanSchema>;

export const followRunSchema = z.object({
  id: z.string().min(1),
  status: z.enum(agentSessionStatuses),
  agentName: z.string().min(1),
  issueKey: z.string().min(1),
  issueTitle: z.string().min(1),
  planPath: z.string().nullable(),
  unitId: z.string().nullable(),
  startedAt: isoTime,
  lastActivityAt: isoTime,
  endedAt: isoTime.nullable(),
  group: z.enum(followRunGroups),
  /** pending for more than 15 minutes: the agent never acknowledged the dispatch */
  stuck: z.boolean(),
  /** question text from the elicitation activity, only when awaitingInput */
  question: z.string().nullable(),
});
export type FollowRun = z.infer<typeof followRunSchema>;

export const followPullRequestSchema = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  number: z.number().int().positive(),
  title: z.string().min(1),
  /** `unknown` when only a session named the PR and no PR link record carries its state */
  state: z.enum(["open", "merged", "closed", "unknown"]),
  url: z.string().url().startsWith("https://github.com/"),
  /** plan that owns the linked unit; null when the PR has no plan unit */
  planPath: z.string().min(1).nullable(),
  unitId: z.string().nullable(),
  runIds: z.array(z.string()),
});
export type FollowPullRequest = z.infer<typeof followPullRequestSchema>;

export const followMilestoneSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  targetDate: z.string().nullable(),
  progress: z.object({ done: z.number().int().min(0), total: z.number().int().min(0) }),
});
export type FollowMilestone = z.infer<typeof followMilestoneSchema>;

export const followRepoSchema = z.object({
  repo: z.string().min(1),
  installationBound: z.boolean(),
});
export type FollowRepo = z.infer<typeof followRepoSchema>;

/** GET /v1/workspaces/:ws/projects/:id/follow: Tallyline's own data, no GitHub reads */
export const followCoreSchema = z.object({
  project: z.object({ id: z.string().min(1), name: z.string().min(1) }),
  plans: z.array(followPlanSchema),
  /** ordered pinned, then live, then recent */
  runs: z.array(followRunSchema),
  /** ids of runs whose issue carries no plan ref */
  runsOutsidePlan: z.array(z.string()),
  pullRequests: z.array(followPullRequestSchema),
  milestones: z.array(followMilestoneSchema),
  /** first incomplete milestone by target date */
  currentMilestoneId: z.string().nullable(),
  repos: z.array(followRepoSchema),
  generatedAt: isoTime,
});
export type FollowCore = z.infer<typeof followCoreSchema>;

export const followCiReasons = ["permission"] as const;

export const followCiItemSchema = z.object({
  repo: z.string().min(1),
  number: z.number().int().positive(),
  state: z.enum(followCiStates),
  /** why the state is `unavailable` */
  reason: z.enum(followCiReasons).nullable(),
  /** set when the value is a cached one served under a rate limit */
  asOf: isoTime.nullable(),
});
export type FollowCiItem = z.infer<typeof followCiItemSchema>;

/** GET …/follow/ci. `asOf` is set when any item is a cached value served under a rate limit */
export const followCiSchema = z.object({
  state: z.enum(followCiEndpointStates),
  asOf: isoTime.nullable(),
  items: z.array(followCiItemSchema),
  message: z.string().nullable(),
});
export type FollowCi = z.infer<typeof followCiSchema>;

export const followVersionSchema = z.object({
  repo: z.string().min(1),
  tag: z.string().min(1),
  /** tag prefix before the first digit: `v`, `ios-v`, `design-v` */
  series: z.string().min(1),
  publishedAt: isoTime.nullable(),
  /** plain text */
  notes: z.string(),
  url: z.string().url().startsWith("https://github.com/"),
});
export type FollowVersion = z.infer<typeof followVersionSchema>;

/** GET …/follow/versions: the `v*` series leads; other series follow it */
export const followVersionsSchema = z.object({
  state: z.enum(followCiEndpointStates),
  asOf: isoTime.nullable(),
  items: z.array(followVersionSchema),
  message: z.string().nullable(),
});
export type FollowVersions = z.infer<typeof followVersionsSchema>;
