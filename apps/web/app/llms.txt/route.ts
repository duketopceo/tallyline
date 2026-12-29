import { NextResponse } from "next/server";
import { FAQ, HOSTED_PRICES, REPO } from "@/components/landing/copy";

// Concise, factual, citation-ready summary for answer engines (Perplexity,
// OAI-SearchBot, ClaudeBot) and developer tools. Matches the landing page copy.
const SITE_URL = process.env.WEB_URL ?? "https://tallyline.app";

export function GET() {
  const lines = [
    "# Tallyline",
    "",
    "> Self-hostable, open-source (AGPL-3.0) issue tracker where humans and coding agents work one board with scoped keys, a review queue, repo roadmap sync, and a full event log.",
    "",
    "## Key Facts",
    "",
    `- Canonical site: ${SITE_URL}`,
    `- Source repository: ${REPO}`,
    "- License: AGPL-3.0 (core server and web app); MIT (MCP server and CLI)",
    "- Stack: Next.js App Router, Hono API, Postgres (Drizzle), MCP server (stdio + Streamable HTTP), CLI, native SwiftUI iOS client",
    "- Workflow states: triage -> backlog -> todo -> in_progress -> in_review -> done (plus canceled, duplicate)",
    "- Agent authentication: scoped `tly_agt_*` API keys with `read` and `write` scopes and per-actor provenance",
    "- Repo roadmap sync: one-way mirror of GitHub `docs/plans/*.md`, `plans/*.md`, `ROADMAP.md`, and merged PR evidence into projects and milestones",
    "",
    "## Self-Host Quickstart",
    "",
    "```bash",
    "npx @duketopceo/tallyline-cli setup",
    "```",
    "",
    "Or with Docker Compose:",
    "",
    "```bash",
    `git clone ${REPO} && cd tallyline`,
    "docker compose -f docker-compose.selfhost.yml up -d",
    "```",
    "",
    "## Pricing",
    "",
    "- Self-host: $0 forever (unlimited workspaces, seats, agents, and runs)",
    "- Free (hosted): $0/month (1 workspace, 3 seats, 3 agents, 1,000 agent runs/month)",
    `- Pro (hosted list price, checkout not open yet): $${HOSTED_PRICES.proYearly}/seat/month billed yearly ($${HOSTED_PRICES.proMonthly} monthly), 25,000 agent runs/month`,
    `- Business (hosted list price, checkout not open yet): $${HOSTED_PRICES.businessYearly}/seat/month billed yearly ($${HOSTED_PRICES.businessMonthly} monthly)`,
    "",
    "## FAQ",
    "",
    ...FAQ.flatMap((item) => [`### ${item.q}`, item.a, ""]),
    "## Public Links",
    "",
    `- [Home](${SITE_URL}/)`,
    `- [GitHub](${REPO})`,
    `- [Deploy guide](${REPO}/blob/main/docs/deploy.md)`,
    `- [Security](${SITE_URL}/security)`,
    `- [Status](${SITE_URL}/status)`,
    `- [Privacy](${SITE_URL}/privacy)`,
    `- [Terms](${SITE_URL}/terms)`,
    "",
  ];
  return new NextResponse(lines.join("\n"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
