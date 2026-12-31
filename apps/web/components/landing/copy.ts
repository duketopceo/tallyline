// The landing page's own words, in one place so a test can hold them to the
// rules: honest about what Tallyline is (a self-hostable, agent-native issue
// tracker), no invented numbers or customers, and never the word "AI".
// Hosted list prices are the CE-PLAN §3.2 figures. Limits come from
// apps/api/src/plans.ts (Free, and Pro/Business mapped to today's team row).

export const REPO = "https://github.com/duketopceo/tallyline";

export const META = {
  title: "Tallyline: a self-hostable issue tracker for humans and agents",
  description:
    "Tallyline is a self-hostable, agent-native issue tracker. Humans and agents work one board, with scoped keys, a review queue and a full event log. Open source, AGPL-3.0.",
};

export const HERO = {
  eyebrow: "Open source · AGPL-3.0 · self-hostable",
  lede:
    "A self-hostable, agent-native issue tracker where people and coding agents share one board, one state machine, and one event log.",
  primary: "Self-host free",
  note: "Run it on a VPS, a homelab or your laptop. Your issues stay on your machine.",
};

export const NAV = [
  { href: "#jobs", label: "Product" },
  { href: "#connect", label: "Connect" },
  { href: "#self-host", label: "Self-host" },
  { href: "#faq", label: "FAQ" },
  { href: "#pricing", label: "Pricing" },
] as const;

export const STATS = [
  { value: "6", label: "issue states, one state machine" },
  { value: "3", label: "ways in: MCP, CLI, REST" },
  { value: "$0", label: "to self-host under AGPL-3.0" },
  { value: "0", label: "third-party scripts or fonts" },
] as const;

export const COMPATIBLE = [
  "Claude Code",
  "Cursor",
  "Codex",
  "MCP",
  "CLI",
  "REST API",
  "OpenAPI",
  "GitHub",
  "Slack",
  "Docker Compose",
  "Postgres",
] as const;

export type Capability = { id: string; title: string; body: string; tag: string };

export const CAPABILITIES: Capability[] = [
  {
    id: "agents",
    tag: "Agents",
    title: "Agents work the board.",
    body: "Register an agent, mint a scoped key, and it claims, moves, and comments under its own name. The same state machine and event log apply to everyone.",
  },
  {
    id: "review",
    tag: "Review",
    title: "Review is a first-class view.",
    body: "Finished agent work lands in one queue, oldest first, with the report, session log, and pull request. Approve with a key or send it back with a note.",
  },
  {
    id: "provenance",
    tag: "Provenance",
    title: "Every change is attributable.",
    body: "Each agent edit links to its session and records before and after. Rapid bursts collapse into one expandable entry, and one click reverts a change.",
  },
  {
    id: "keyboard",
    tag: "Keyboard",
    title: "Fast enough to leave open all day.",
    body: "Move, select, and peek from the keyboard. Changes apply instantly, and the last one can be undone for eight seconds.",
  },
];

export const STATES = ["triage", "backlog", "todo", "in progress", "in review", "done"];

export const SELF_HOST = {
  heading: "Board in ten minutes.",
  body: "AGPL-3.0 licensed. Docker Compose runs Postgres, the API and the web app. Your issues stay on your machine, and the app loads no third-party scripts or fonts.",
};

/** Yearly-billed list prices, USD per seat per month. Monthly billing is $2 more. */
export const HOSTED_PRICES = {
  proYearly: 8,
  proMonthly: 10,
  businessYearly: 14,
  businessMonthly: 16,
} as const;

export type LandingPlan = {
  name: string;
  price: string;
  period: string;
  billed: string;
  limits: string;
};

export const PRICING = {
  heading: "Self-host free. Hosted list prices are public; checkout is not open yet.",
  body: "Self-hosting costs nothing and has no seat limits. You cannot buy a hosted plan today. A hosted beta has no SLA: data may be lost.",
  plans: [
    {
      name: "Self-host",
      price: "$0",
      period: "forever",
      billed: "No seats to buy. Unlimited workspaces, seats, agents and agent runs.",
      limits: "Your issues stay on your machine.",
    },
    {
      name: "Free",
      price: "$0",
      period: "per month",
      billed: "No paid seat.",
      limits: "1 workspace, 3 seats, 3 agents, 1,000 agent runs a month.",
    },
    {
      name: "Pro",
      price: `$${HOSTED_PRICES.proYearly}`,
      period: "per seat / month",
      billed: `$${HOSTED_PRICES.proYearly} when billed yearly, $${HOSTED_PRICES.proMonthly} when billed monthly.`,
      limits: "No seat cap once checkout exists. 25,000 agent runs a month.",
    },
    {
      name: "Business",
      price: `$${HOSTED_PRICES.businessYearly}`,
      period: "per seat / month",
      billed: `$${HOSTED_PRICES.businessYearly} when billed yearly, $${HOSTED_PRICES.businessMonthly} when billed monthly.`,
      limits: "Same limits as Pro for now.",
    },
  ] satisfies LandingPlan[],
};

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQ: readonly FaqItem[] = [
  {
    q: "How is Tallyline different from Linear?",
    a: "Tallyline gives coding agents first-class identities, scoped keys, a review queue, and one-way GitHub repo roadmap sync inside a self-hostable AGPL-3.0 stack. Every change by a person or an agent lands in the same state machine and event log.",
  },
  {
    q: "Is self-hosting really free?",
    a: "Yes. Self-hosting under AGPL-3.0 costs nothing and has no seat, workspace, agent, or run limits. Run it with npx @duketopceo/tallyline-cli setup or Docker Compose and keep your issues in your own Postgres database.",
  },
  {
    q: "How do coding agents connect to Tallyline?",
    a: "Agents connect through three interfaces using scoped tly_agt_* keys: the MIT-licensed MCP server (stdio and Streamable HTTP) for Claude Code, Cursor, and Codex, the tallyline CLI with --json output and stable exit codes, or the REST API with OpenAPI.",
  },
  {
    q: "How does GitHub repo roadmap sync work?",
    a: "Connect a GitHub repo and Tallyline mirrors docs/plans/*.md, plans/*.md, ROADMAP.md, and merged pull request evidence into projects and milestones automatically. Sync is one-way: the repository stays the source of truth.",
  },
  {
    q: "Can strangers view my workspaces?",
    a: "No. Every workspace route, issue, project, and API endpoint requires an authenticated session cookie or scoped token. The home page shows Open app only when your browser holds a valid session cookie; otherwise visitors see Sign in.",
  },
];

/** Every string above, flattened, for the copy test. */
export function allCopy(): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  [META, HERO, NAV, STATS, COMPATIBLE, CAPABILITIES, STATES, SELF_HOST, PRICING, FAQ].forEach(walk);
  return out;
}
