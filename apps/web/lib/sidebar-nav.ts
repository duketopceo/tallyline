import { filtersFromObject, filtersToQuery } from "@/lib/filters";
import { hintFor } from "@/lib/goto-map";

// The sidebar as data: sections of items, with the active state and the `g`
// hints already decided. components/app/shell.tsx only renders it.

export interface NavBadge {
  kind: "waiting" | "live";
  count: number;
  /** the words a screen reader and the badge itself show, for example "2 waiting" */
  label: string;
}

export interface NavItem {
  id: string;
  href: string;
  label: string;
  hint?: string;
  count?: number;
  /** run badges on a project row: waiting first, then live; absent at zero */
  badges?: NavBadge[];
  current: boolean;
}

export interface NavSection {
  id: "following" | "work" | "planning" | "settings";
  label: string;
  items: NavItem[];
  /** shown when the group has no items but should still explain itself */
  empty?: string;
  /** a "view all" link under a capped list */
  more?: { href: string; label: string };
}

export interface RunCounts {
  live: number;
  waiting: number;
}

export interface NavInput {
  role: string | undefined;
  counts: { triage: number; review: number; unread: number };
  projects: { id: string; name: string }[];
  /** live and waiting run counts per project id, from the portfolio read */
  runCounts?: Record<string, RunCounts>;
  views: { id: string; name: string; filters: Record<string, unknown> }[];
  pathname: string;
  /** the current query string without the leading "?" */
  search: string;
}

export const PROJECTS_IN_SIDEBAR = 8;
export const SAVED_VIEWS_IN_SIDEBAR = 5;

// The API lists projects oldest first, so a plain head-of-list cap hid every new
// project. Show the newest ones, plus the open project when it is older, in
// creation order; the switcher and "View all" still reach the rest.
function sidebarProjects<P extends { id: string }>(projects: P[], pathname: string): P[] {
  const openId = /^\/projects\/([^/]+)/.exec(pathname)?.[1];
  const open = openId ? projects.find((p) => p.id === openId) : undefined;
  const newest = projects.slice(-PROJECTS_IN_SIDEBAR);
  if (!open || newest.includes(open)) return newest;
  const keep = new Set([open, ...newest.slice(1)]);
  return projects.filter((p) => keep.has(p));
}

/** "N waiting" (urgent) then "N live" (healthy); each hidden at zero. */
export function runBadges(counts: RunCounts | undefined): NavBadge[] {
  const out: NavBadge[] = [];
  if (counts && counts.waiting > 0) out.push({ kind: "waiting", count: counts.waiting, label: `${counts.waiting} waiting` });
  if (counts && counts.live > 0) out.push({ kind: "live", count: counts.live, label: `${counts.live} live` });
  return out;
}

// Four sections in this order (DESIGN.md, Web route map): Following, Work, Planning, Settings.
export function buildSidebarNav(input: NavInput): NavSection[] {
  const { pathname } = input;
  const views = input.views.map((v) => ({ ...v, q: filtersToQuery(filtersFromObject(v.filters)) }));
  const activeView = pathname === "/issues" ? views.find((v) => v.q === input.search) : undefined;
  const inArea = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const item = (id: string, href: string, label: string, current: boolean, count = 0): NavItem => {
    const hint = hintFor(href);
    return { id, href, label, current, ...(hint ? { hint } : {}), ...(count > 0 ? { count } : {}) };
  };

  const isAdmin = input.role === "owner" || input.role === "admin";
  const projectRows: NavItem[] = sidebarProjects(input.projects, pathname).map((p) => {
    const badges = runBadges(input.runCounts?.[p.id]);
    return {
      id: `project-${p.id}`,
      href: `/projects/${p.id}`,
      label: p.name,
      current: inArea(`/projects/${p.id}`),
      ...(badges.length > 0 ? { badges } : {}),
    };
  });
  // on a project page the project row is the one current item; Overview keeps
  // the highlight only when that project is not in the capped list
  const onListedProject = projectRows.some((r) => r.current);
  const onOverviewArea = inArea("/overview") || (pathname.startsWith("/projects/") && !onListedProject);

  const savedViews: NavItem[] = views.slice(0, SAVED_VIEWS_IN_SIDEBAR).map((v) => ({
    id: `view-${v.id}`,
    href: `/issues?${v.q}`,
    label: v.name,
    current: activeView?.id === v.id,
  }));

  const sections: NavSection[] = [
    {
      id: "following",
      label: "Following",
      items: [item("overview", "/overview", "Overview", onOverviewArea), ...projectRows],
      ...(input.projects.length === 0 ? { empty: "No projects yet" } : {}),
      ...(input.projects.length > PROJECTS_IN_SIDEBAR
        ? { more: { href: "/overview", label: `View all ${input.projects.length}` } }
        : {}),
    },
    {
      id: "work",
      label: "Work",
      items: [
        item("my-issues", "/my-issues", "My issues", inArea("/my-issues")),
        item("inbox", "/notifications", "Inbox", inArea("/notifications"), input.counts.unread),
        item("triage", "/triage", "Triage", inArea("/triage"), input.counts.triage),
        item("review", "/review", "Review", inArea("/review"), input.counts.review),
        item("board", "/board", "Board", inArea("/board")),
        item("issues", "/issues", "Issues", (pathname === "/issues" && !activeView) || pathname.startsWith("/issues/")),
        item("support", "/support", "Support", inArea("/support")),
        ...savedViews,
      ],
    },
    {
      id: "planning",
      label: "Planning",
      items: [
        item("roadmap", "/roadmap", "Roadmap", inArea("/roadmap")),
        item("cycle", "/cycle", "Cycles", inArea("/cycle")),
        item("insights", "/insights", "Insights", inArea("/insights")),
        item("activity", "/activity", "Activity", inArea("/activity")),
      ],
    },
    {
      id: "settings",
      label: "Settings",
      items: isAdmin ? [item("settings", "/settings", "Settings", inArea("/settings"))] : [],
    },
  ];

  return sections.filter((s) => s.items.length > 0 || s.empty);
}

/** The flat list the mobile drawer and tests walk. */
export function allItems(sections: NavSection[]): NavItem[] {
  return sections.flatMap((s) => s.items);
}
