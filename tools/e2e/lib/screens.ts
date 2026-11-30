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
  /** Set only when the screen is expected to end on a different path. The gate asserts it. */
  redirectsTo?: string;
}

/** Routes that only redirect to a screen already gated. They are not probed. */
export const REDIRECT_ONLY: readonly { path: string; redirectsTo: string }[] = [{ path: "/projects", redirectsTo: "/overview" }];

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
  { name: "overview", path: "/overview" },
  { name: "notifications", path: "/notifications" },
  { name: "project-updates", path: "/projects/:project/updates" },
  { name: "support", path: "/support" },
  { name: "welcome", path: "/welcome" },
  { name: "settings-agents-connect", path: "/settings/agents/connect" },
  { name: "settings-ai", path: "/settings/ai" },
  { name: "settings-ai-openrouter", path: "/settings/ai/openrouter" },
  { name: "settings-appearance", path: "/settings/appearance" },
  { name: "settings-cycles", path: "/settings/cycles" },
  { name: "settings-dev-inbox", path: "/settings/dev-inbox" },
  { name: "settings-devices", path: "/settings/devices" },
  { name: "settings-integrations", path: "/settings/integrations" },
  { name: "settings-invites", path: "/settings/invites" },
  { name: "settings-labels", path: "/settings/labels" },
  { name: "settings-projects", path: "/settings/projects" },
  { name: "settings-providers", path: "/settings/providers" },
  { name: "settings-tokens", path: "/settings/tokens" },
  { name: "settings-usage", path: "/settings/usage" },
  { name: "workspaces", path: "/workspaces" },
  { name: "device", path: "/device" },
  { name: "link", path: "/link" },
  { name: "forgot-password", path: "/forgot-password", kind: "out" },
  { name: "reset-password", path: "/reset-password", kind: "out" },
  { name: "verify-email", path: "/verify-email", kind: "out" },
  { name: "privacy", path: "/privacy", kind: "out" },
  { name: "security", path: "/security", kind: "out" },
  { name: "status", path: "/status", kind: "out" },
  { name: "terms", path: "/terms", kind: "out" },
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

/** The pathname a screen must end on after navigation. */
export function expectedPathname(screen: Screen, ids: { issue: string; project: string }): string {
  return resolvePath(screen.redirectsTo ?? screen.path, ids);
}
