import type {
  FollowCi,
  FollowCore,
  FollowVersions,
} from "@tallyline/types";

// Typed fixtures for the Design v1 mock screens (apps/web/app/(design)). Every
// name, repo and host here is invented: this repo is public and runs a privacy
// scan. Times are fixed so screenshots do not drift; MOCK_NOW is "now".

export const MOCK_NOW = "2026-01-05T10:00:00.000Z";

export const MOCK_PROJECT = { id: "prj_harbor", name: "Harbor Ledger", key: "HBL" } as const;
export const MOCK_REPO = "acme-labs/harbor-ledger";
export const PLAN_PATH = "docs/plans/2026-01-02-001-feat-ledger-export-plan.md";

const at = (minutesAgo: number) =>
  new Date(Date.parse(MOCK_NOW) - minutesAgo * 60_000).toISOString();

export const followCore: FollowCore = {
  project: { id: MOCK_PROJECT.id, name: MOCK_PROJECT.name },
  generatedAt: MOCK_NOW,
  repos: [{ repo: MOCK_REPO, installationBound: true }],
  plans: [
    {
      path: PLAN_PATH,
      title: "Ledger export and reconciliation",
      repo: MOCK_REPO,
      latestImport: { sha: "3f9c2ab", importedAt: at(60 * 52) },
      units: [
        { id: "U1", title: "Export schema and fixtures", state: "done", issueKey: "HBL-41", phase: "Phase 1", liveRunId: null, movedTo: null },
        { id: "U2", title: "CSV writer with streaming", state: "done", issueKey: "HBL-42", phase: "Phase 1", liveRunId: null, movedTo: null },
        { id: "U3", title: "Reconciliation job", state: "running", issueKey: "HBL-43", phase: "Phase 1", liveRunId: "run_3", movedTo: null },
        { id: "U4", title: "Export endpoint and auth", state: "in_review", issueKey: "HBL-44", phase: "Phase 2", liveRunId: null, movedTo: null },
        { id: "U5", title: "Retry and dead-letter queue", state: "running", issueKey: "HBL-45", phase: "Phase 2", liveRunId: "run_1", movedTo: null },
        { id: "U6", title: "Admin export history view", state: "queued", issueKey: "HBL-46", phase: "Phase 2", liveRunId: null, movedTo: null },
        { id: "U7", title: "Scheduled exports", state: "not_imported", issueKey: null, phase: "Phase 3", liveRunId: null, movedTo: null },
        { id: "U8", title: "Legacy importer cleanup", state: "dropped", issueKey: "HBL-48", phase: "Phase 3", liveRunId: null, movedTo: "Ledger Mobile" },
      ],
    },
  ],
  runs: [
    {
      id: "run_1",
      status: "awaitingInput",
      agentName: "claude-code",
      issueKey: "HBL-45",
      issueTitle: "Retry and dead-letter queue",
      planPath: PLAN_PATH,
      unitId: "U5",
      startedAt: at(38),
      lastActivityAt: at(4),
      endedAt: null,
      group: "pinned",
      stuck: false,
      question: "The dead-letter queue can keep failed rows for 7 or 30 days. Which retention should I use?",
    },
    {
      id: "run_3",
      status: "active",
      agentName: "claude-code",
      issueKey: "HBL-43",
      issueTitle: "Reconciliation job",
      planPath: PLAN_PATH,
      unitId: "U3",
      startedAt: at(21),
      lastActivityAt: at(1),
      endedAt: null,
      group: "live",
      stuck: false,
      question: null,
    },
    {
      id: "run_4",
      status: "complete",
      agentName: "codex",
      issueKey: "HBL-44",
      issueTitle: "Export endpoint and auth",
      planPath: PLAN_PATH,
      unitId: "U4",
      startedAt: at(190),
      lastActivityAt: at(142),
      endedAt: at(142),
      group: "recent",
      stuck: false,
      question: null,
    },
    {
      id: "run_5",
      status: "error",
      agentName: "codex",
      issueKey: "HBL-47",
      issueTitle: "Flaky snapshot test on CI",
      planPath: null,
      unitId: null,
      startedAt: at(310),
      lastActivityAt: at(296),
      endedAt: at(296),
      group: "recent",
      stuck: false,
      question: null,
    },
    {
      id: "run_6",
      status: "pending",
      agentName: "claude-code",
      issueKey: "HBL-49",
      issueTitle: "Rename export columns",
      planPath: null,
      unitId: null,
      startedAt: at(40),
      lastActivityAt: at(40),
      endedAt: null,
      group: "live",
      stuck: true,
      question: null,
    },
  ],
  pullRequests: [
    { repo: MOCK_REPO, number: 118, title: "feat(export): reconciliation job", state: "open", url: `https://github.com/${MOCK_REPO}/pull/118`, unitId: "U3", runIds: ["run_3"] },
    { repo: MOCK_REPO, number: 116, title: "feat(export): export endpoint and auth", state: "open", url: `https://github.com/${MOCK_REPO}/pull/116`, unitId: "U4", runIds: ["run_4"] },
    { repo: MOCK_REPO, number: 112, title: "feat(export): streaming CSV writer", state: "merged", url: `https://github.com/${MOCK_REPO}/pull/112`, unitId: "U2", runIds: [] },
  ],
  runsOutsidePlan: ["run_5", "run_6"],
  currentMilestoneId: "ms_1",
  milestones: [
    { id: "ms_1", title: "Phase 1: export core", targetDate: "2026-01-09", progress: { done: 2, total: 3 } },
    { id: "ms_2", title: "Phase 2: delivery and recovery", targetDate: "2026-01-23", progress: { done: 0, total: 3 } },
    { id: "ms_3", title: "Phase 3: scheduling", targetDate: null, progress: { done: 0, total: 2 } },
  ],
};

export const followCi: FollowCi = {
  state: "ok",
  asOf: null,
  message: null,
  items: [
    { repo: MOCK_REPO, number: 118, state: "pending", reason: null, asOf: null },
    { repo: MOCK_REPO, number: 116, state: "failing", reason: null, asOf: null },
    { repo: MOCK_REPO, number: 112, state: "passing", reason: null, asOf: null },
  ],
};

export const followCiPermission: FollowCi = {
  state: "ok",
  asOf: null,
  message: null,
  items: followCi.items.map((p) => ({ ...p, state: "unavailable" as const, reason: "permission" as const })),
};

export const followVersions: FollowVersions = {
  state: "ok",
  asOf: null,
  message: null,
  items: [
    { repo: MOCK_REPO, tag: "v0.9.2", series: "v", publishedAt: at(60 * 24 * 6), notes: "Fixes a rounding error in monthly totals.", url: `https://github.com/${MOCK_REPO}/releases/tag/v0.9.2` },
    { repo: MOCK_REPO, tag: "v0.9.1", series: "v", publishedAt: at(60 * 24 * 19), notes: "Adds the ledger summary report.", url: `https://github.com/${MOCK_REPO}/releases/tag/v0.9.1` },
    { repo: MOCK_REPO, tag: "ios-v0.4.0", series: "ios-v", publishedAt: at(60 * 24 * 12), notes: "Companion app build.", url: `https://github.com/${MOCK_REPO}/releases/tag/ios-v0.4.0` },
  ],
};

export const followCoreEmpty: FollowCore = {
  ...followCore,
  plans: [],
  runs: [],
  pullRequests: [],
  milestones: [],
  runsOutsidePlan: [],
  currentMilestoneId: null,
};

export const followCoreNoRepo: FollowCore = { ...followCore, repos: [] };

export const FOLLOW_ERROR_MESSAGE = "The API did not answer in time (timeout after 8 s).";

interface MockSidebarProject {
  id: string;
  name: string;
  waiting: number;
  live: number;
}

export const sidebarProjects: MockSidebarProject[] = [
  { id: "prj_harbor", name: "Harbor Ledger", waiting: 1, live: 1 },
  { id: "prj_lantern", name: "Lantern Docs", waiting: 0, live: 2 },
  { id: "prj_quarry", name: "Quarry Sync", waiting: 0, live: 0 },
  { id: "prj_mobile", name: "Ledger Mobile", waiting: 0, live: 0 },
];

export type MockIssueState = "triage" | "todo" | "in_progress" | "in_review" | "done";

export interface MockIssue {
  key: string;
  title: string;
  state: MockIssueState;
  priority: "urgent" | "high" | "medium" | "low";
  assignee: string;
  agent: boolean;
  updatedMinutesAgo: number;
}

export const mockIssues: MockIssue[] = [
  { key: "HBL-45", title: "Retry and dead-letter queue", state: "in_progress", priority: "high", assignee: "claude-code", agent: true, updatedMinutesAgo: 4 },
  { key: "HBL-43", title: "Reconciliation job", state: "in_progress", priority: "high", assignee: "claude-code", agent: true, updatedMinutesAgo: 1 },
  { key: "HBL-44", title: "Export endpoint and auth", state: "in_review", priority: "medium", assignee: "codex", agent: true, updatedMinutesAgo: 142 },
  { key: "HBL-46", title: "Admin export history view", state: "todo", priority: "medium", assignee: "Mira Okafor", agent: false, updatedMinutesAgo: 410 },
  { key: "HBL-47", title: "Flaky snapshot test on CI", state: "triage", priority: "urgent", assignee: "codex", agent: true, updatedMinutesAgo: 296 },
  { key: "HBL-49", title: "Rename export columns", state: "todo", priority: "low", assignee: "claude-code", agent: true, updatedMinutesAgo: 40 },
  { key: "HBL-42", title: "CSV writer with streaming", state: "done", priority: "medium", assignee: "Mira Okafor", agent: false, updatedMinutesAgo: 60 * 30 },
  { key: "HBL-41", title: "Export schema and fixtures", state: "done", priority: "medium", assignee: "Mira Okafor", agent: false, updatedMinutesAgo: 60 * 52 },
];

interface MockOverviewRow {
  id: string;
  name: string;
  repo: string;
  waiting: number;
  live: number;
  openIssues: number;
  phase: string;
  phaseProgress: { done: number; total: number };
}

export const overviewRows: MockOverviewRow[] = [
  { id: "prj_harbor", name: "Harbor Ledger", repo: MOCK_REPO, waiting: 1, live: 1, openIssues: 12, phase: "Phase 1: export core", phaseProgress: { done: 2, total: 3 } },
  { id: "prj_lantern", name: "Lantern Docs", repo: "acme-labs/lantern-docs", waiting: 0, live: 2, openIssues: 7, phase: "Phase 1: content model", phaseProgress: { done: 4, total: 6 } },
  { id: "prj_quarry", name: "Quarry Sync", repo: "acme-labs/quarry-sync", waiting: 0, live: 0, openIssues: 3, phase: "Phase 3: hardening", phaseProgress: { done: 5, total: 5 } },
  { id: "prj_mobile", name: "Ledger Mobile", repo: "acme-labs/ledger-mobile", waiting: 0, live: 0, openIssues: 9, phase: "Phase 1: shell", phaseProgress: { done: 0, total: 4 } },
];

export const issueDetail = {
  key: "HBL-45",
  title: "Retry and dead-letter queue",
  state: "in_progress" as MockIssueState,
  priority: "high",
  assignee: "claude-code",
  project: MOCK_PROJECT.name,
  planRef: `${PLAN_PATH} U5`,
  description:
    "Failed export rows are retried three times with backoff, then moved to a dead-letter queue. The queue keeps rows for a fixed retention and exposes a replay action to admins.",
  timeline: [
    { actor: "claude-code", agent: true, text: "Read the plan unit and the existing queue module.", minutesAgo: 36 },
    { actor: "claude-code", agent: true, text: "Added the retry policy with exponential backoff and a jitter cap.", minutesAgo: 22 },
    { actor: "claude-code", agent: true, text: "Opened the dead-letter table migration. Waiting on the retention choice.", minutesAgo: 4 },
  ],
};

export const boardColumns: { state: MockIssueState; label: string }[] = [
  { state: "triage", label: "Triage" },
  { state: "todo", label: "Todo" },
  { state: "in_progress", label: "In progress" },
  { state: "in_review", label: "In review" },
  { state: "done", label: "Done" },
];

export const roadmapPhases = [
  { id: "ms_1", title: "Phase 1: export core", target: "Jan 9", done: 2, total: 3 },
  { id: "ms_2", title: "Phase 2: delivery and recovery", target: "Jan 23", done: 0, total: 3 },
  { id: "ms_3", title: "Phase 3: scheduling", target: "No date", done: 0, total: 2 },
];

export const settingsSections = [
  { name: "Workspace", detail: "Name, slug and default project" },
  { name: "Members", detail: "4 people and 2 agents" },
  { name: "Agents", detail: "claude-code, codex" },
  { name: "Integrations", detail: "GitHub: 3 repos bound" },
  { name: "Appearance", detail: "Theme: system" },
];

export const MOCK_SCREENS = [
  { slug: "overview", title: "Workspace overview" },
  { slug: "follow", title: "Project Follow, desktop master-detail" },
  { slug: "follow-detail", title: "Project Follow, pushed run detail (mobile)" },
  { slug: "follow-loading", title: "Follow, every panel loading" },
  { slug: "follow-empty", title: "Follow, every panel empty" },
  { slug: "follow-error", title: "Follow, stale banner with GitHub panels failed" },
  { slug: "follow-error-core", title: "Follow, core read failed" },
  { slug: "follow-ci-permission", title: "Follow, CI unavailable (permission)" },
  { slug: "follow-no-repo", title: "Follow, no repo bound" },
  { slug: "issues", title: "Issues list" },
  { slug: "issue-detail", title: "Issue detail" },
  { slug: "board", title: "Board" },
  { slug: "roadmap", title: "Roadmap" },
  { slug: "settings", title: "Settings" },
] as const;

export type MockScreenSlug = (typeof MOCK_SCREENS)[number]["slug"];

export function isMockScreen(slug: string): slug is MockScreenSlug {
  return MOCK_SCREENS.some((s) => s.slug === slug);
}
