import { describe, expect, it } from "vitest";
import { GOTO } from "./goto-map";
import { allItems, buildSidebarNav, PROJECTS_IN_SIDEBAR, runBadges, SAVED_VIEWS_IN_SIDEBAR, type NavInput } from "./sidebar-nav";

const base: NavInput = {
  role: "member",
  counts: { triage: 0, review: 0, unread: 0 },
  projects: [],
  views: [],
  pathname: "/my-issues",
  search: "",
};
const nav = (o: Partial<NavInput> = {}) => buildSidebarNav({ ...base, ...o });
const find = (o: Partial<NavInput>, id: string) => allItems(nav(o)).find((i) => i.id === id);
const currentIds = (o: Partial<NavInput>) => allItems(nav(o)).filter((i) => i.current).map((i) => i.id);

describe("buildSidebarNav", () => {
  it("builds the four sections of DESIGN.md in order", () => {
    expect(nav({ role: "owner" }).map((s) => s.id)).toEqual(["following", "work", "planning", "settings"]);
    expect(nav({ role: "owner" }).map((s) => s.label)).toEqual(["Following", "Work", "Planning", "Settings"]);
    expect(nav()[0]!.items.map((i) => i.label)).toEqual(["Overview"]);
    expect(nav()[1]!.items.map((i) => i.label)).toEqual(["My issues", "Inbox", "Triage", "Review", "Board", "Issues", "Support"]);
    expect(nav()[2]!.items.map((i) => i.label)).toEqual(["Roadmap", "Cycles", "Insights", "Activity"]);
  });

  it("drops the Settings section for members, who have no Settings item", () => {
    expect(nav({ role: "member" }).map((s) => s.id)).toEqual(["following", "work", "planning"]);
    expect(nav({ role: "admin" }).at(-1)!.items.map((i) => i.id)).toEqual(["settings"]);
  });

  it("carries no icon on any item: nav labels are text", () => {
    for (const i of allItems(nav({ role: "owner", projects: [{ id: "a", name: "A" }] }))) {
      expect(Object.keys(i)).not.toContain("icon");
    }
  });

  it("shows Settings only to owners and admins", () => {
    expect(find({ role: "member" }, "settings")).toBeUndefined();
    expect(find({ role: "owner" }, "settings")).toBeDefined();
    expect(find({ role: "admin" }, "settings")).toBeDefined();
  });

  it("badges only the non-zero counts", () => {
    const o = { counts: { triage: 3, review: 0, unread: 12 } };
    expect(find(o, "triage")?.count).toBe(3);
    expect(find(o, "inbox")?.count).toBe(12);
    expect(find(o, "review")?.count).toBeUndefined();
  });

  it("marks exactly one item current on a project page", () => {
    const projects = [{ id: "abc", name: "Kate" }, { id: "def", name: "Cairn" }];
    expect(currentIds({ projects, pathname: "/projects/abc" })).toEqual(["project-abc"]);
  });

  // the API lists projects oldest first (created_at asc)
  const many = Array.from({ length: PROJECTS_IN_SIDEBAR + 4 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
  const projectIds = (o: Partial<NavInput>) =>
    nav(o)
      .find((s) => s.id === "following")!
      .items.filter((i) => i.id !== "overview")
      .map((i) => i.id);

  it("lists the newest projects in creation order, so a new project always shows", () => {
    expect(projectIds({ projects: many })).toEqual(
      many.slice(-PROJECTS_IN_SIDEBAR).map((p) => `project-${p.id}`),
    );
  });

  it("pins the open project into the capped list and marks it current", () => {
    const ids = projectIds({ projects: many, pathname: "/projects/p0" });
    expect(ids).toHaveLength(PROJECTS_IN_SIDEBAR);
    expect(ids[0]).toBe("project-p0");
    expect(ids).toContain(`project-p${many.length - 1}`);
    expect(currentIds({ projects: many, pathname: "/projects/p0" })).toEqual(["project-p0"]);
  });

  it("keeps Overview current on a project page the list does not know", () => {
    expect(currentIds({ projects: many, pathname: "/projects/unknown" })).toEqual(["overview"]);
  });

  it("marks Issues for a key and the saved view, not Issues, for a matching query", () => {
    expect(currentIds({ pathname: "/issues/TLY-1" })).toEqual(["issues"]);
    const views = [{ id: "v1", name: "Mine", filters: { state: ["todo"] } }];
    const q = allItems(nav({ views })).find((i) => i.id === "view-v1")!.href.split("?")[1]!;
    expect(currentIds({ views, pathname: "/issues", search: q })).toEqual(["view-v1"]);
    expect(currentIds({ views, pathname: "/issues", search: "" })).toEqual(["issues"]);
  });

  it("explains an empty Following group and caps a long one with a link", () => {
    const empty = nav().find((s) => s.id === "following")!;
    expect(empty.items.map((i) => i.id)).toEqual(["overview"]);
    expect(empty.empty).toBe("No projects yet");
    const projects = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
    const capped = nav({ projects }).find((s) => s.id === "following")!;
    expect(capped.items.filter((i) => i.id.startsWith("project-"))).toHaveLength(PROJECTS_IN_SIDEBAR);
    expect(capped.more).toEqual({ href: "/overview", label: "View all 12" });
  });

  it("builds the project badges from the run counts: waiting first, live second, nothing at zero", () => {
    const projects = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
    const runCounts = { a: { live: 3, waiting: 2 }, b: { live: 1, waiting: 0 }, c: { live: 0, waiting: 0 } };
    expect(find({ projects, runCounts }, "project-a")?.badges).toEqual([
      { kind: "waiting", count: 2, label: "2 waiting" },
      { kind: "live", count: 3, label: "3 live" },
    ]);
    expect(find({ projects, runCounts }, "project-b")?.badges).toEqual([{ kind: "live", count: 1, label: "1 live" }]);
    expect(find({ projects, runCounts }, "project-c")?.badges).toBeUndefined();
    expect(find({ projects }, "project-a")?.badges).toBeUndefined();
    expect(runBadges(undefined)).toEqual([]);
  });

  it("lists saved views after Support, capped", () => {
    const views = Array.from({ length: SAVED_VIEWS_IN_SIDEBAR + 3 }, (_, i) => ({ id: `v${i}`, name: `V${i}`, filters: { state: ["todo"] } }));
    const work = nav({ views }).find((s) => s.id === "work")!;
    const ids = work.items.map((i) => i.id);
    expect(ids.indexOf("support")).toBe(ids.findIndex((x) => x.startsWith("view-")) - 1);
    expect(ids.filter((x) => x.startsWith("view-"))).toHaveLength(SAVED_VIEWS_IN_SIDEBAR);
  });

  it("only advertises g-sequences that exist, one per item", () => {
    const hints = allItems(nav({ role: "owner" })).filter((i) => i.hint);
    for (const i of hints) {
      const key = i.hint!.replace(/^g /, "");
      expect(GOTO[key], i.label).toBe(i.href);
    }
    expect(new Set(hints.map((i) => i.hint)).size).toBe(hints.length);
  });
});
