import type {
  FollowCi,
  FollowCiItem,
  FollowCiState,
  FollowCore,
  FollowMilestone,
  FollowPlan,
  FollowPullRequest,
  FollowRun,
  FollowUnit,
  FollowUnitState,
  FollowVersion,
  FollowVersions,
} from "@tallyline/types";

// Pure rules of the Follow screen (DESIGN.md, The Follow Screen): status tables, run grouping,
// selection and deep links, default detail, stream-event matching and the time words. Nothing
// here touches React or the network, so every rule is unit-tested in follow.test.ts.

export type Tone = "urgent" | "attention" | "healthy" | "neutral";

export const UNIT_STATUS: Record<FollowUnitState, [Tone, string]> = {
  triage: ["neutral", "In triage"],
  queued: ["neutral", "Queued"],
  running: ["attention", "Running"],
  in_review: ["attention", "In review"],
  done: ["healthy", "Done"],
  dropped: ["neutral", "Dropped"],
  not_imported: ["neutral", "Not imported"],
  removed_from_plan: ["neutral", "Removed from plan"],
};

export const CI_STATUS: Record<FollowCiState, [Tone, string]> = {
  passing: ["healthy", "Passing"],
  failing: ["urgent", "Failing"],
  pending: ["attention", "Pending"],
  "no-checks": ["neutral", "No checks"],
  unavailable: ["neutral", "CI unavailable — permission"],
  error: ["attention", "CI error"],
};

export const LIVE_STATUSES = ["pending", "active", "stopping"] as const;
const isLive = (r: FollowRun) => (LIVE_STATUSES as readonly string[]).includes(r.status);

export function runStatus(run: Pick<FollowRun, "status" | "stuck">): [Tone, string] {
  switch (run.status) {
    case "awaitingInput":
      return ["urgent", "Needs input"];
    case "active":
      return ["healthy", "Live"];
    case "pending":
      return run.stuck ? ["attention", "Stuck"] : ["neutral", "Starting"];
    case "stopping":
      return ["attention", "Stopping"];
    case "complete":
      return ["healthy", "Complete"];
    case "error":
      return ["urgent", "Failed"];
    case "stale":
      return ["attention", "Stale"];
  }
}

export function unitStatus(unit: Pick<FollowUnit, "state" | "movedTo">): [Tone, string] {
  const [tone, label] = UNIT_STATUS[unit.state];
  return [tone, unit.movedTo ? `${label}, moved to ${unit.movedTo}` : label];
}

/** CI badge words: the status label, plus "as of <time>" when a rate-limited cache answered. */
export function ciStatus(item: Pick<FollowCiItem, "state" | "asOf">): [Tone, string] {
  const [tone, label] = CI_STATUS[item.state];
  return [tone, item.asOf ? `${label} as of ${clockTime(item.asOf)}` : label];
}

export function ciFor(ci: FollowCi | null, pr: Pick<FollowPullRequest, "repo" | "number">): FollowCiItem | null {
  return ci?.items.find((i) => i.repo === pr.repo && i.number === pr.number) ?? null;
}

/** PRs carrying a unit, scoped by plan and unit id: unit ids repeat across plans. */
export function pullRequestsForUnit(core: FollowCore, planPath: string, unitId: string): FollowPullRequest[] {
  return core.pullRequests.filter((p) => p.planPath === planPath && p.unitId === unitId);
}

/** The plan unit a PR carries; null when no plan with that path has the unit. */
export function unitForPullRequest(
  core: FollowCore,
  pr: Pick<FollowPullRequest, "planPath" | "unitId">,
): { plan: FollowPlan; unit: FollowUnit } | null {
  if (!pr.planPath || !pr.unitId) return null;
  for (const plan of core.plans) {
    if (plan.path !== pr.planPath) continue;
    const unit = plan.units.find((u) => u.id === pr.unitId);
    if (unit) return { plan, unit };
  }
  return null;
}

// ── Selection and deep links ─────────────────────────────────────────────

export type Sel =
  | { kind: "run"; id: string }
  | { kind: "unit"; planPath: string; unitId: string }
  | { kind: "pr"; repo: string; number: number };

/** The `sel` value: `run:<id>`, `unit:<encoded planPath>:<unitId>`, `pr:<owner/name>#<n>`. */
export function formatSel(sel: Sel): string {
  switch (sel.kind) {
    case "run":
      return `run:${sel.id}`;
    case "unit":
      return `unit:${encodeURIComponent(sel.planPath)}:${sel.unitId}`;
    case "pr":
      return `pr:${sel.repo}#${sel.number}`;
  }
}

export function parseSel(value: string | null | undefined): Sel | null {
  if (!value) return null;
  const run = /^run:(.+)$/.exec(value);
  if (run) return { kind: "run", id: run[1]! };
  const unit = /^unit:([^:]+):(.+)$/.exec(value);
  if (unit) {
    try {
      return { kind: "unit", planPath: decodeURIComponent(unit[1]!), unitId: unit[2]! };
    } catch {
      return null;
    }
  }
  const pr = /^pr:([\w.-]+\/[\w.-]+)#(\d+)$/.exec(value);
  if (pr) return { kind: "pr", repo: pr[1]!, number: Number(pr[2]) };
  return null;
}

/** `?sel=...`, built with URLSearchParams so `#` and `/` are encoded, never concatenated. */
export function selQuery(sel: Sel | null): string {
  if (!sel) return "";
  const p = new URLSearchParams();
  p.set("sel", formatSel(sel));
  return `?${p.toString()}`;
}

export const selKey = (sel: Sel): string => formatSel(sel);

/** The deep link a person arrives with: `?sel=` wins, `?run=<id>` is the accepted short form. */
export function readSelection(params: { get(name: string): string | null }): { sel: Sel | null; rewrite: string | null } {
  const sel = parseSel(params.get("sel"));
  if (sel) return { sel, rewrite: null };
  const legacy = params.get("run");
  if (legacy && !params.get("sel")) {
    const s: Sel = { kind: "run", id: legacy };
    return { sel: s, rewrite: selQuery(s) };
  }
  return { sel: null, rewrite: null };
}

export type Detail = { kind: "summary" } | Sel;

/** Pinned run, else the newest live run, else the summary: the detail pane is never blank. */
export function defaultDetail(core: FollowCore): Detail {
  const pinned = core.runs.find((r) => r.status === "awaitingInput");
  if (pinned) return { kind: "run", id: pinned.id };
  const live = core.runs.filter(isLive).sort((a, b) => Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt))[0];
  if (live) return { kind: "run", id: live.id };
  return { kind: "summary" };
}

const GONE: Record<Sel["kind"], string> = {
  run: "That run is no longer on this project",
  unit: "That unit is no longer on this project",
  pr: "That pull request is no longer on this project",
};

/** What the detail pane shows for a selection. A stale or unknown selection falls back, with a note. */
export function resolveDetail(core: FollowCore, sel: Sel | null): { detail: Detail; note: string | null } {
  if (!sel) return { detail: defaultDetail(core), note: null };
  const found =
    sel.kind === "run"
      ? core.runs.some((r) => r.id === sel.id)
      : sel.kind === "unit"
        ? core.plans.some((p) => p.path === sel.planPath && p.units.some((u) => u.id === sel.unitId))
        : core.pullRequests.some((p) => p.repo === sel.repo && p.number === sel.number);
  return found ? { detail: sel, note: null } : { detail: defaultDetail(core), note: GONE[sel.kind] };
}

/** Next or previous id in the visible row order. Selection is kept by id, so a reorder never moves it. */
export function stepRow(ids: readonly string[], current: string | null, dir: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const at = current === null ? -1 : ids.indexOf(current);
  if (at === -1) return dir === 1 ? ids[0]! : ids[ids.length - 1]!;
  return ids[Math.min(ids.length - 1, Math.max(0, at + dir))]!;
}

/** `]` and `[`: the first row of the next or previous panel that has rows. */
export function stepPanel(panels: readonly { id: string; rows: readonly string[] }[], currentPanel: string | null, dir: 1 | -1): string | null {
  const withRows = panels.filter((p) => p.rows.length > 0);
  if (withRows.length === 0) return null;
  const at = withRows.findIndex((p) => p.id === currentPanel);
  if (at === -1) return withRows[dir === 1 ? 0 : withRows.length - 1]!.rows[0]!;
  const next = withRows[Math.min(withRows.length - 1, Math.max(0, at + dir))]!;
  return next.rows[0]!;
}

// ── Run grouping ─────────────────────────────────────────────────────────

export interface RunUnitGroup {
  unitId: string | null;
  unitTitle: string | null;
  runs: FollowRun[];
}
export interface RunGroup {
  key: string;
  planPath: string | null;
  planTitle: string | null;
  live: boolean;
  newest: number;
  units: RunUnitGroup[];
}
export interface RunGrouping {
  pinned: FollowRun[];
  groups: RunGroup[];
  /** runs listed in groups, pinned excluded */
  listed: number;
}

const activityOf = (r: FollowRun) => Date.parse(r.lastActivityAt);

function byLiveThenNewest(a: FollowRun, b: FollowRun): number {
  return Number(isLive(b)) - Number(isLive(a)) || activityOf(b) - activityOf(a);
}

/**
 * pinned: awaitingInput, always first. Everything else groups by plan, then unit, then "Runs outside
 * a plan" last. A pinned run never appears again in its group. Groups holding a live run come first.
 */
export function groupRuns(core: FollowCore): RunGrouping {
  const pinned = core.runs.filter((r) => r.status === "awaitingInput");
  const rest = core.runs.filter((r) => r.status !== "awaitingInput");
  const planByPath = new Map(core.plans.map((p) => [p.path, p]));
  const byPlan = new Map<string, FollowRun[]>();
  for (const r of rest) {
    const key = r.planPath ?? "";
    const list = byPlan.get(key);
    if (list) list.push(r);
    else byPlan.set(key, [r]);
  }
  const groups: RunGroup[] = [];
  for (const [key, runs] of byPlan) {
    const plan = key ? planByPath.get(key) : undefined;
    const byUnit = new Map<string, FollowRun[]>();
    for (const r of runs) {
      const list = byUnit.get(r.unitId ?? "");
      if (list) list.push(r);
      else byUnit.set(r.unitId ?? "", [r]);
    }
    const units: RunUnitGroup[] = [...byUnit.entries()].map(([unitId, rs]) => {
      const unit = plan?.units.find((u) => u.id === unitId);
      return { unitId: unitId || null, unitTitle: unit?.title ?? null, runs: [...rs].sort(byLiveThenNewest) };
    });
    units.sort(
      (a, b) =>
        Number(b.runs.some(isLive)) - Number(a.runs.some(isLive)) || Math.max(...b.runs.map(activityOf)) - Math.max(...a.runs.map(activityOf)),
    );
    groups.push({
      key: key || "outside",
      planPath: key || null,
      planTitle: key ? (plan?.title ?? key) : null,
      live: runs.some(isLive),
      newest: Math.max(...runs.map(activityOf)),
      units,
    });
  }
  groups.sort((a, b) => {
    if ((a.planPath === null) !== (b.planPath === null)) return a.planPath === null ? 1 : -1;
    return Number(b.live) - Number(a.live) || b.newest - a.newest;
  });
  return { pinned, groups, listed: rest.length };
}

// ── Roadmap phase, versions, summary ─────────────────────────────────────

export function currentPhase(core: FollowCore): { current: FollowMilestone | null; next: FollowMilestone | null } {
  const open = (m: FollowMilestone) => m.progress.done < m.progress.total;
  const current = core.milestones.find((m) => m.id === core.currentMilestoneId) ?? core.milestones.find(open) ?? core.milestones[0] ?? null;
  const next = core.milestones.find((m) => m !== current && open(m)) ?? null;
  return { current, next };
}

export function splitVersions(v: FollowVersions): { lead: FollowVersion[]; other: FollowVersion[] } {
  return { lead: v.items.filter((i) => i.series === "v"), other: v.items.filter((i) => i.series !== "v") };
}

export interface Summary {
  plans: number;
  units: number;
  byState: Record<FollowUnitState, number>;
  lastRelease: string | null;
}

export function summarize(core: FollowCore, versions: FollowVersions | null): Summary {
  const units = core.plans.flatMap((p) => p.units);
  const byState = Object.fromEntries(Object.keys(UNIT_STATUS).map((k) => [k, 0])) as Record<FollowUnitState, number>;
  for (const u of units) byState[u.state] += 1;
  const lead = versions ? splitVersions(versions).lead[0] : undefined;
  return { plans: core.plans.length, units: units.length, byState, lastRelease: lead?.tag ?? versions?.items[0]?.tag ?? null };
}

// ── Stream events ────────────────────────────────────────────────────────

export interface StreamEvent {
  entityType: string;
  action: string;
  issueKey: string | null;
  projectId: string | null;
  sessionId: string | null;
}

export function parseStreamEvent(raw: string): StreamEvent | null {
  try {
    const e = JSON.parse(raw) as {
      entityType?: unknown;
      action?: unknown;
      issueKey?: unknown;
      projectId?: unknown;
      after?: { sessionId?: unknown } | null;
    };
    if (typeof e.entityType !== "string" || typeof e.action !== "string") return null;
    return {
      entityType: e.entityType,
      action: e.action,
      issueKey: typeof e.issueKey === "string" ? e.issueKey : null,
      projectId: typeof e.projectId === "string" ? e.projectId : null,
      sessionId: typeof e.after?.sessionId === "string" ? e.after.sessionId : null,
    };
  } catch {
    return null;
  }
}

/** Does this event concern the project: its project id, or one of the issue keys the core read lists. */
export function touchesProject(e: StreamEvent, projectId: string, issueKeys: ReadonlySet<string>): boolean {
  if (e.entityType !== "issue") return false;
  return e.projectId === projectId || (e.issueKey !== null && issueKeys.has(e.issueKey));
}

export function projectIssueKeys(core: FollowCore | null): Set<string> {
  const keys = new Set<string>();
  if (!core) return keys;
  for (const r of core.runs) keys.add(r.issueKey);
  for (const p of core.plans) for (const u of p.units) if (u.issueKey) keys.add(u.issueKey);
  return keys;
}

/** Runs that are pinned now and were not before: the live region announces these once. */
export function newlyPinned(before: ReadonlySet<string>, core: FollowCore): FollowRun[] {
  return core.runs.filter((r) => r.status === "awaitingInput" && !before.has(r.id));
}

// ── Time words ───────────────────────────────────────────────────────────

export function relTime(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m ago`;
  if (m < 60 * 24) return `${Math.floor(m / 60)}h ago`;
  return `${Math.floor(m / (60 * 24))}d ago`;
}

export function durationText(startIso: string, endIso: string | null, now: number): string {
  const end = endIso ? Date.parse(endIso) : now;
  const m = Math.max(0, Math.round((end - Date.parse(startIso)) / 60_000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/** "Updated 12s ago": seconds under a minute, then the minute words. */
export function updatedText(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return `Updated ${s}s ago`;
  const m = Math.floor(s / 60);
  return m < 60 ? `Updated ${m}m ago` : `Updated ${Math.floor(m / 60)}h ago`;
}

/** HH:MM in the viewer's time zone, for titles and the stale banner. */
export function clockTime(iso: string | number): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export const REFETCH_DEBOUNCE_MS = 500;

/** YYYY-MM-DD HH:MM in the viewer's time zone: the absolute time a relative one stands for. */
export function absTime(iso: string | number): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The GitHub page `o` opens: the PR, or the plan source of a unit. Runs have none. https only. */
export function githubUrlFor(core: FollowCore, sel: Sel): string | null {
  if (sel.kind === "pr") return githubHref(core.pullRequests.find((p) => p.repo === sel.repo && p.number === sel.number)?.url);
  if (sel.kind === "unit") {
    const plan = core.plans.find((p) => p.path === sel.planPath);
    if (!plan || !/^[\w.-]+\/[\w.-]+$/.test(plan.repo)) return null;
    return `https://github.com/${plan.repo}/blob/HEAD/${plan.path.split("/").map(encodeURIComponent).join("/")}`;
  }
  return null;
}

export interface ProjectTab {
  id: "follow" | "issues" | "board" | "roadmap" | "settings";
  label: string;
  href: string;
}

/** The project sub-nav (DESIGN.md): links, not client state. Settings is for owners and admins only. */
export function projectTabs(projectId: string, canAdmin: boolean): ProjectTab[] {
  const q = `?project=${encodeURIComponent(projectId)}`;
  return [
    { id: "follow", label: "Follow", href: `/projects/${encodeURIComponent(projectId)}` },
    { id: "issues", label: "Issues", href: `/issues${q}` },
    { id: "board", label: "Board", href: `/board${q}` },
    { id: "roadmap", label: "Roadmap", href: `/roadmap${q}` },
    ...(canAdmin ? [{ id: "settings" as const, label: "Settings", href: "/settings/projects" }] : []),
  ];
}

/** A link target the screen may open: https://github.com only, whatever the API sent. */
export function githubHref(url: string | null | undefined): string | null {
  return typeof url === "string" && url.startsWith("https://github.com/") ? url : null;
}
