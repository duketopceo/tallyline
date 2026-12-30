import type { FollowCore, FollowPlan, FollowRun } from "@tallyline/types";
import { describe, expect, it } from "vitest";
import { followCore, followCoreEmpty, followCi, followCiPermission, followVersions, MOCK_REPO, PLAN_PATH } from "./follow-test-fixtures";
import {
  absTime,
  githubHref,
  githubUrlFor,
  ciFor,
  ciStatus,
  clockTime,
  defaultDetail,
  durationText,
  formatSel,
  groupRuns,
  newlyPinned,
  parseSel,
  parseStreamEvent,
  projectTabs,
  projectIssueKeys,
  pullRequestsForUnit,
  readSelection,
  relTime,
  resolveDetail,
  runStatus,
  selQuery,
  splitVersions,
  stepPanel,
  stepRow,
  summarize,
  touchesProject,
  unitForPullRequest,
  unitStatus,
  updatedText,
} from "./follow";

const run = (over: Partial<FollowRun>): FollowRun => ({
  id: "r",
  status: "active",
  agentName: "claude-code",
  issueKey: "HBL-1",
  issueTitle: "t",
  planPath: PLAN_PATH,
  unitId: "U1",
  startedAt: "2026-01-05T09:00:00.000Z",
  lastActivityAt: "2026-01-05T09:30:00.000Z",
  endedAt: null,
  group: "live",
  stuck: false,
  question: null,
  ...over,
});
const withRuns = (runs: FollowRun[]): FollowCore => ({ ...followCore, runs });

describe("groupRuns", () => {
  it("pins awaitingInput runs and never lists them again in a group", () => {
    const g = groupRuns(followCore);
    expect(g.pinned.map((r) => r.id)).toEqual(["run_1"]);
    const listed = g.groups.flatMap((x) => x.units.flatMap((u) => u.runs.map((r) => r.id)));
    expect(listed).not.toContain("run_1");
    expect(g.listed).toBe(followCore.runs.length - 1);
  });

  it("puts runs outside a plan last and groups by plan, then unit", () => {
    const g = groupRuns(followCore);
    expect(g.groups.at(-1)!.planPath).toBeNull();
    const plan = g.groups[0]!;
    expect(plan.planPath).toBe(PLAN_PATH);
    expect(plan.planTitle).toBe("Ledger export and reconciliation");
    expect(plan.units.map((u) => u.unitId)).toContain("U3");
    expect(plan.units.find((u) => u.unitId === "U3")!.unitTitle).toBe("Reconciliation job");
  });

  it("orders live before recent inside a group, newest first", () => {
    const g = groupRuns(
      withRuns([
        run({ id: "old", status: "complete", lastActivityAt: "2026-01-05T09:50:00.000Z" }),
        run({ id: "live-old", lastActivityAt: "2026-01-05T09:10:00.000Z" }),
        run({ id: "live-new", lastActivityAt: "2026-01-05T09:40:00.000Z" }),
      ]),
    );
    expect(g.groups[0]!.units[0]!.runs.map((r) => r.id)).toEqual(["live-new", "live-old", "old"]);
  });

  it("orders groups holding a live run first, ordered by newest activity", () => {
    const g = groupRuns(
      withRuns([
        run({ id: "a", planPath: "docs/plans/a.md", status: "complete", lastActivityAt: "2026-01-05T09:59:00.000Z" }),
        run({ id: "b", planPath: "docs/plans/b.md", lastActivityAt: "2026-01-05T09:00:00.000Z" }),
        run({ id: "c", planPath: null, unitId: null, lastActivityAt: "2026-01-05T09:58:00.000Z" }),
      ]),
    );
    expect(g.groups.map((x) => x.planPath)).toEqual(["docs/plans/b.md", "docs/plans/a.md", null]);
  });

  it("titles a group by its path when the plan is not in the core read", () => {
    const g = groupRuns(withRuns([run({ planPath: "docs/plans/gone.md" })]));
    expect(g.groups[0]!.planTitle).toBe("docs/plans/gone.md");
  });

  it("returns no groups for an empty project", () => {
    expect(groupRuns(followCoreEmpty)).toEqual({ pinned: [], groups: [], listed: 0 });
  });
});

describe("selection and deep links", () => {
  it("round-trips run, unit and pr selections", () => {
    const sels = [
      { kind: "run", id: "run_3" },
      { kind: "unit", planPath: PLAN_PATH, unitId: "U3" },
      { kind: "pr", repo: MOCK_REPO, number: 118 },
    ] as const;
    for (const s of sels) expect(parseSel(formatSel(s))).toEqual(s);
  });

  it("builds the query with URLSearchParams: # is %23 and the whole value is encoded", () => {
    expect(selQuery({ kind: "pr", repo: "owner/repo", number: 123 })).toBe("?sel=pr%3Aowner%2Frepo%23123");
    expect(selQuery({ kind: "run", id: "abc" })).toBe("?sel=run%3Aabc");
    expect(selQuery(null)).toBe("");
  });

  it("encodes the plan path inside a unit value", () => {
    const q = selQuery({ kind: "unit", planPath: "docs/plans/x y.md", unitId: "U2" });
    const value = new URLSearchParams(q).get("sel")!;
    expect(value).toBe("unit:docs%2Fplans%2Fx%20y.md:U2");
    expect(parseSel(value)).toEqual({ kind: "unit", planPath: "docs/plans/x y.md", unitId: "U2" });
  });

  it("parses what a browser decodes from a PR deep link", () => {
    const params = new URLSearchParams("sel=pr%3Aowner%2Frepo%23123");
    expect(parseSel(params.get("sel"))).toEqual({ kind: "pr", repo: "owner/repo", number: 123 });
  });

  it("rejects malformed values instead of throwing", () => {
    for (const bad of ["", "run:", "unit:%E0%A4%A:U1", "pr:not-a-repo#1", "pr:a/b#x", "nope:1", null, undefined]) {
      expect(parseSel(bad as string | null)).toBeNull();
    }
  });

  it("accepts ?run=<id> as the short form and asks for a rewrite to ?sel=", () => {
    const out = readSelection(new URLSearchParams("run=abc"));
    expect(out.sel).toEqual({ kind: "run", id: "abc" });
    expect(out.rewrite).toBe("?sel=run%3Aabc");
    expect(readSelection(new URLSearchParams("sel=run%3Aabc&run=zzz")).rewrite).toBeNull();
    expect(readSelection(new URLSearchParams("")).sel).toBeNull();
  });
});

describe("detail pane", () => {
  it("defaults to the pinned run, then the newest live run, then the summary", () => {
    expect(defaultDetail(followCore)).toEqual({ kind: "run", id: "run_1" });
    const live = withRuns([
      run({ id: "x", lastActivityAt: "2026-01-05T09:00:00.000Z" }),
      run({ id: "y", lastActivityAt: "2026-01-05T09:30:00.000Z" }),
      run({ id: "z", status: "complete", lastActivityAt: "2026-01-05T09:59:00.000Z" }),
    ]);
    expect(defaultDetail(live)).toEqual({ kind: "run", id: "y" });
    expect(defaultDetail(withRuns([run({ status: "complete" })]))).toEqual({ kind: "summary" });
    expect(defaultDetail(followCoreEmpty)).toEqual({ kind: "summary" });
  });

  it("shows a known selection as it is", () => {
    const sel = { kind: "run", id: "run_3" } as const;
    expect(resolveDetail(followCore, sel)).toEqual({ detail: sel, note: null });
  });

  it("falls back with a note for a stale selection, never an error", () => {
    expect(resolveDetail(followCore, { kind: "run", id: "gone" })).toEqual({
      detail: { kind: "run", id: "run_1" },
      note: "That run is no longer on this project",
    });
    expect(resolveDetail(followCoreEmpty, { kind: "pr", repo: MOCK_REPO, number: 1 })).toEqual({
      detail: { kind: "summary" },
      note: "That pull request is no longer on this project",
    });
    expect(resolveDetail(followCore, { kind: "unit", planPath: PLAN_PATH, unitId: "U99" }).note).toBe("That unit is no longer on this project");
  });
});

describe("keyboard stepping keeps the selection by id", () => {
  const ids = ["run:a", "run:b", "unit:c", "pr:d"];
  it("moves to the next and previous row and clamps at the ends", () => {
    expect(stepRow(ids, "run:b", 1)).toBe("unit:c");
    expect(stepRow(ids, "run:b", -1)).toBe("run:a");
    expect(stepRow(ids, "pr:d", 1)).toBe("pr:d");
    expect(stepRow(ids, "run:a", -1)).toBe("run:a");
  });

  it("starts at an end when nothing is focused, and returns null for no rows", () => {
    expect(stepRow(ids, null, 1)).toBe("run:a");
    expect(stepRow(ids, null, -1)).toBe("pr:d");
    expect(stepRow([], null, 1)).toBeNull();
  });

  it("stays on the same id when the order changes", () => {
    const reordered = ["unit:c", "run:b", "run:a", "pr:d"];
    expect(stepRow(reordered, "run:b", 1)).toBe("run:a");
    expect(stepRow(reordered, "run:b", -1)).toBe("unit:c");
  });

  it("falls to an end when the focused row left the list", () => {
    expect(stepRow(["run:a"], "run:gone", 1)).toBe("run:a");
  });

  it("jumps panels with ] and [, skipping empty panels", () => {
    const panels = [
      { id: "runs", rows: ["run:a", "run:b"] },
      { id: "plans", rows: [] },
      { id: "prs", rows: ["pr:d"] },
    ];
    expect(stepPanel(panels, "runs", 1)).toBe("pr:d");
    expect(stepPanel(panels, "prs", -1)).toBe("run:a");
    expect(stepPanel(panels, null, 1)).toBe("run:a");
    expect(stepPanel([], null, 1)).toBeNull();
  });
});

describe("status tables", () => {
  it("maps run states to the DESIGN.md colours and labels", () => {
    expect(runStatus({ status: "awaitingInput", stuck: false })).toEqual(["urgent", "Needs input"]);
    expect(runStatus({ status: "active", stuck: false })).toEqual(["healthy", "Live"]);
    expect(runStatus({ status: "pending", stuck: false })).toEqual(["neutral", "Starting"]);
    expect(runStatus({ status: "pending", stuck: true })).toEqual(["attention", "Stuck"]);
    expect(runStatus({ status: "error", stuck: false })).toEqual(["urgent", "Failed"]);
    expect(runStatus({ status: "stale", stuck: false })).toEqual(["attention", "Stale"]);
  });

  it("appends the project a moved unit went to", () => {
    expect(unitStatus({ state: "dropped", movedTo: "Ledger Mobile" })).toEqual(["neutral", "Dropped, moved to Ledger Mobile"]);
    expect(unitStatus({ state: "running", movedTo: null })).toEqual(["attention", "Running"]);
  });

  it("labels CI, with the cache time when a rate limit served it", () => {
    expect(ciStatus({ state: "unavailable", asOf: null })).toEqual(["neutral", "CI unavailable — permission"]);
    const [tone, label] = ciStatus({ state: "passing", asOf: "2026-01-05T10:00:00.000Z" });
    expect(tone).toBe("healthy");
    expect(label).toMatch(/^Passing as of \d\d:\d\d$/);
  });

  it("finds the CI item of a pull request by repo and number", () => {
    expect(ciFor(followCi, { repo: MOCK_REPO, number: 116 })?.state).toBe("failing");
    expect(ciFor(followCi, { repo: MOCK_REPO, number: 999 })).toBeNull();
    expect(ciFor(null, { repo: MOCK_REPO, number: 116 })).toBeNull();
    expect(ciFor(followCiPermission, { repo: MOCK_REPO, number: 116 })?.reason).toBe("permission");
  });
});

describe("pull request unit scope", () => {
  const OTHER_PLAN = "docs/plans/2026-01-03-001-feat-mobile-export-plan.md";
  const basePlan = followCore.plans[0]!;
  const otherUnit = { ...basePlan.units[1]!, title: "Mobile CSV writer", issueKey: "HBL-52" };
  const otherPlan: FollowPlan = { ...basePlan, path: OTHER_PLAN, title: "Mobile export", units: [otherUnit] };
  const otherPr = {
    ...followCore.pullRequests[2]!,
    number: 212,
    title: "feat(mobile): streaming CSV writer",
    planPath: OTHER_PLAN,
    runIds: [],
  };
  const OTHER_REPO = "acme-labs/mobile-ledger";
  const core: FollowCore = {
    ...followCore,
    plans: [...followCore.plans, otherPlan],
    pullRequests: [...followCore.pullRequests, otherPr],
  };

  it("attaches only pull requests whose plan and unit ids both match", () => {
    expect(pullRequestsForUnit(core, PLAN_PATH, "U2").map((p) => p.number)).toEqual([112]);
    expect(pullRequestsForUnit(core, OTHER_PLAN, "U2").map((p) => p.number)).toEqual([212]);
  });

  it("resolves a pull request's unit inside the plan it names", () => {
    expect(unitForPullRequest(core, otherPr)).toEqual({ plan: otherPlan, unit: otherUnit });
    expect(unitForPullRequest(core, { ...otherPr, planPath: "docs/plans/gone.md" })).toBeNull();
    expect(unitForPullRequest(core, { ...otherPr, planPath: null })).toBeNull();
  });

  it("checks every plan that shares a path before giving up", () => {
    const firstPlan: FollowPlan = { ...basePlan, units: [basePlan.units[0]!] };
    const laterUnit = { ...otherUnit, title: "Later plan CSV writer" };
    const laterPlan: FollowPlan = { ...basePlan, repo: OTHER_REPO, units: [laterUnit] };
    const sharedPathCore: FollowCore = { ...followCore, plans: [firstPlan, laterPlan] };
    const pr = { ...otherPr, planPath: PLAN_PATH, unitId: laterUnit.id };
    expect(unitForPullRequest(sharedPathCore, pr)).toEqual({ plan: laterPlan, unit: laterUnit });
  });
});

describe("stream events", () => {
  const frame = (o: object) => JSON.stringify({ entityType: "issue", action: "session_update", ...o });

  it("parses a session event with its session id", () => {
    expect(parseStreamEvent(frame({ issueKey: "HBL-45", projectId: "p1", after: { sessionId: "s1" } }))).toEqual({
      entityType: "issue",
      action: "session_update",
      issueKey: "HBL-45",
      projectId: "p1",
      sessionId: "s1",
    });
  });

  it("drops malformed frames", () => {
    expect(parseStreamEvent("not json")).toBeNull();
    expect(parseStreamEvent(JSON.stringify({ action: "x" }))).toBeNull();
  });

  it("matches events by project id or by a known issue key, issue events only", () => {
    const keys = projectIssueKeys(followCore);
    expect(keys.has("HBL-45")).toBe(true);
    expect(keys.has("HBL-46")).toBe(true);
    const ev = (o: object) => parseStreamEvent(frame(o))!;
    expect(touchesProject(ev({ projectId: "p1" }), "p1", keys)).toBe(true);
    expect(touchesProject(ev({ issueKey: "HBL-45", projectId: null }), "p1", keys)).toBe(true);
    expect(touchesProject(ev({ issueKey: "OTHER-1", projectId: "p2" }), "p1", keys)).toBe(false);
    expect(touchesProject(parseStreamEvent(JSON.stringify({ entityType: "comment", action: "created", projectId: "p1" }))!, "p1", keys)).toBe(false);
  });

  it("collects no keys before the core read arrives", () => {
    expect(projectIssueKeys(null).size).toBe(0);
  });

  it("finds runs that became pinned since the last read", () => {
    expect(newlyPinned(new Set(), followCore).map((r) => r.id)).toEqual(["run_1"]);
    expect(newlyPinned(new Set(["run_1"]), followCore)).toEqual([]);
  });
});

describe("summary and versions", () => {
  it("counts units by state and names the last release", () => {
    const s = summarize(followCore, followVersions);
    expect(s.plans).toBe(1);
    expect(s.units).toBe(8);
    expect(s.byState.done).toBe(2);
    expect(s.byState.running).toBe(2);
    expect(s.lastRelease).toBe("v0.9.2");
  });

  it("has no release before versions load or when there are none", () => {
    expect(summarize(followCoreEmpty, null).lastRelease).toBeNull();
    expect(summarize(followCoreEmpty, { ...followVersions, items: [] }).lastRelease).toBeNull();
  });

  it("splits the v series from the other series", () => {
    const { lead, other } = splitVersions(followVersions);
    expect(lead.map((v) => v.tag)).toEqual(["v0.9.2", "v0.9.1"]);
    expect(other.map((v) => v.tag)).toEqual(["ios-v0.4.0"]);
  });
});

describe("time words", () => {
  const now = Date.parse("2026-01-05T10:00:00.000Z");
  it("says now, minutes, hours and days", () => {
    expect(relTime("2026-01-05T10:00:00.000Z", now)).toBe("now");
    expect(relTime("2026-01-05T09:56:00.000Z", now)).toBe("4m ago");
    expect(relTime("2026-01-05T07:00:00.000Z", now)).toBe("3h ago");
    expect(relTime("2026-01-03T10:00:00.000Z", now)).toBe("2d ago");
  });
  it("formats a run duration, live or ended", () => {
    expect(durationText("2026-01-05T09:21:00.000Z", null, now)).toBe("39m");
    expect(durationText("2026-01-05T08:15:00.000Z", "2026-01-05T09:20:00.000Z", now)).toBe("1h 05m");
  });
  it("writes the toolbar freshness", () => {
    expect(updatedText(now - 12_000, now)).toBe("Updated 12s ago");
    expect(updatedText(now - 6 * 60_000, now)).toBe("Updated 6m ago");
  });
  it("writes a clock time", () => {
    expect(clockTime(now)).toMatch(/^\d\d:\d\d$/);
  });
});

describe("o: the GitHub page of a selection", () => {
  it("opens the PR url and the plan source of a unit, never for a run", () => {
    expect(githubUrlFor(followCore, { kind: "pr", repo: MOCK_REPO, number: 118 })).toBe(`https://github.com/${MOCK_REPO}/pull/118`);
    expect(githubUrlFor(followCore, { kind: "unit", planPath: PLAN_PATH, unitId: "U3" })).toBe(`https://github.com/${MOCK_REPO}/blob/HEAD/${PLAN_PATH}`);
    expect(githubUrlFor(followCore, { kind: "run", id: "run_1" })).toBeNull();
    expect(githubUrlFor(followCore, { kind: "pr", repo: MOCK_REPO, number: 1 })).toBeNull();
    expect(githubUrlFor(followCore, { kind: "unit", planPath: "nope.md", unitId: "U1" })).toBeNull();
  });
  it("writes an absolute time", () => {
    expect(absTime("2026-01-05T10:00:00.000Z")).toMatch(/^2026-01-0[45] \d\d:\d\d$/);
  });
});

describe("project tabs", () => {
  it("lists Follow, Issues, Board, Roadmap and, for admins only, Settings", () => {
    expect(projectTabs("p1", false).map((t) => t.label)).toEqual(["Follow", "Issues", "Board", "Roadmap"]);
    expect(projectTabs("p1", true).map((t) => t.label)).toEqual(["Follow", "Issues", "Board", "Roadmap", "Settings"]);
  });
  it("points each tab at its route with the project filter", () => {
    const hrefs = Object.fromEntries(projectTabs("p 1", true).map((t) => [t.id, t.href]));
    expect(hrefs).toEqual({
      follow: "/projects/p%201",
      issues: "/issues?project=p%201",
      board: "/board?project=p%201",
      roadmap: "/roadmap?project=p%201",
      settings: "/settings/projects",
    });
  });
});

describe("githubHref", () => {
  it("allows only https://github.com links", () => {
    expect(githubHref("https://github.com/acme-labs/harbor-ledger/pull/1")).toBe("https://github.com/acme-labs/harbor-ledger/pull/1");
    for (const bad of ["http://github.com/a/b", "javascript:alert(1)", "https://evil.example/github.com/", "", null, undefined]) expect(githubHref(bad)).toBeNull();
  });
});
