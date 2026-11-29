// The primary web screens, shared by the design gate (tests/design-gate.spec.ts) and the
// screenshot script (scripts/shoot.mjs). Plain data and erasable TypeScript only, so node can
// import it directly. `:issue` and `:project` are filled in by the caller.

export interface Screen {
  name: string;
  path: string;
  /** "out" screens render logged out (landing, login). */
  kind?: "out";
  /** The screenshot script takes the whole page for these. */
  full?: boolean;
}

export const SCREENS: readonly Screen[] = [
  { name: "my-issues", path: "/my-issues" },
  { name: "issues", path: "/issues" },
  { name: "board", path: "/board" },
  { name: "issue", path: "/issues/:issue" },
  { name: "triage", path: "/triage" },
  { name: "review", path: "/review" },
  { name: "cycle", path: "/cycle" },
  { name: "roadmap", path: "/roadmap" },
  { name: "insights", path: "/insights" },
  { name: "activity", path: "/activity" },
  { name: "project", path: "/projects/:project" },
  { name: "settings", path: "/settings" },
  { name: "settings-members", path: "/settings/members" },
  { name: "settings-account", path: "/settings/account" },
  { name: "settings-workspace", path: "/settings/workspace" },
  { name: "settings-agents", path: "/settings/agents" },
  { name: "landing", path: "/", kind: "out", full: true },
  { name: "login", path: "/login", kind: "out" },
];

export const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;

export const THEMES = ["dark", "light"] as const;

export function resolvePath(path: string, ids: { issue: string; project: string }): string {
  return path.replace(":issue", ids.issue).replace(":project", ids.project);
}
