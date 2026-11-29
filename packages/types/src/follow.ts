import { z } from "zod";
import { agentSessionStatuses } from "./agent-session.js";

// Follow screen read model (Design v1, KTD6). Types and Zod schemas only: the
// API (U7) implements them and the web mocks (U2) are validated against them.

export const followUnitStates = [
  "triage",
  "queued",
  "running",
  "in_review",
  "done",
  "dropped",
  "not_imported",
  "removed",
] as const;
export type FollowUnitState = (typeof followUnitStates)[number];

export const followCiStates = [
  "passing",
  "failing",
  "pending",
  "no_checks",
  "unavailable",
  "error",
] as const;
export type FollowCiState = (typeof followCiStates)[number];

export const followCiEndpointStates = ["ok", "no_repo", "error"] as const;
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
  sha: z.string().min(7).max(40),
  importedAt: isoTime,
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
  /** question text from the elicitation activity, only when awaitingInput */
  question: z.string().nullable(),
});
export type FollowRun = z.infer<typeof followRunSchema>;

export const followPullRequestSchema = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  number: z.number().int().positive(),
  title: z.string().min(1),
  state: z.enum(["open", "merged", "closed"]),
  url: z.string().url().startsWith("https://github.com/"),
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
  runs: z.array(followRunSchema),
  pullRequests: z.array(followPullRequestSchema),
  milestones: z.array(followMilestoneSchema),
  repos: z.array(followRepoSchema),
  generatedAt: isoTime,
});
export type FollowCore = z.infer<typeof followCoreSchema>;

export const followCiPullSchema = z.object({
  repo: z.string().min(1),
  number: z.number().int().positive(),
  state: z.enum(followCiStates),
  /** set when the value is a cached one served under a rate limit */
  asOf: isoTime.nullable(),
});
export type FollowCiPull = z.infer<typeof followCiPullSchema>;

/** GET …/follow/ci */
export const followCiSchema = z.object({
  state: z.enum(followCiEndpointStates),
  pulls: z.array(followCiPullSchema),
  message: z.string().nullable(),
});
export type FollowCi = z.infer<typeof followCiSchema>;

export const followVersionSchema = z.object({
  repo: z.string().min(1),
  tag: z.string().min(1),
  series: z.string().min(1),
  publishedAt: isoTime,
  notes: z.string(),
  url: z.string().url().startsWith("https://github.com/"),
});
export type FollowVersion = z.infer<typeof followVersionSchema>;

/** GET …/follow/versions: the `v*` series leads; other series collapse under it */
export const followVersionsSchema = z.object({
  state: z.enum(followCiEndpointStates),
  versions: z.array(followVersionSchema),
  message: z.string().nullable(),
});
export type FollowVersions = z.infer<typeof followVersionsSchema>;
