---
title: "All-repo floorplan dashboard — sortable visual repo atlas with ce-plan drill-down"
type: feat
date: 2026-11-14
depends_on: tallyline CE-PLAN.md
roadmap_area: tallyline app (new dashboard surfaces)
---

# All-repo floorplan dashboard

## Goal Capsule

- **Objective:** One highly visual, sortable dashboard showing every repo (dev/public/private toggles), where a click opens the repo's ce-plan stack. No scrolling through GitHub to find "what's alive".
- **Means:** Tallyline web app extension (floorplan `Map/AssetList/OfficeDetail` pattern) fed by a GitHub-REST stats reader (size, languages, branches, PR/commit windows) + local `codebase-memory` + Argus review summaries. Recharts for tiles/sparklines/heatmaps (sonar-verified 2026-11-14).
- **Authority:** GitHub REST/GraphQL docs (size in KB, `/languages`, branches, PR `state`+date windows, Actions run conclusions, stats endpoints with 10k-commit/async caveats); dashboard pattern docs (card-first scanning, persistent toolbar, heatmap density). Floorplan `Bartlett-server-001/floorplan` (graphified 2026-11-14: 72 nodes, 120 edges) is the component reference.
- **Stop conditions:** Stop if stats endpoints' async/202 responses can't be cached honestly ("updating" state required); stop if any public-repo data would leak private totals into shared views.

## Requirements

- **R1 (repo roster).** Every repo from GitHub API (owner's repos) ∪ local clones (`~/Documents/github/**`) ∪ Kurultai Hey presence (live agent claims). Each card: name, visibility (dev/public/private chips), language mix (top-3 + bar), disk size KB (labeled, not working-tree size), branch count (protected marked), open PRs/issues, last activity.
- **R2 (sorting/filtering).** Persistent toolbar above the grid: sort by size, commits (7d/MTD), total PRs, recent PRs (7d), last activity, name; filter by visibility, language, activity window, archivable. Same fixed windows on every card.
- **R3 (activity visuals).** Card sparkline (30-day commits/PRs), detail heatmap (GitHub calendar density, consistent 4-step scale + legend + text alternative). No color-only encoding.
- **R4 (repo drill-down = ce-plan viewer).** Click card → detail panel: `ROADMAP.md` state, `docs/plans/` rendered cards (status draft/landed/superseded from frontmatter), open PR list, CI pass rate (completed runs ÷ completed, excl. cancelled), eval-gate % where present.
- **R5 (local health signals).** codebase-memory index present/stale per repo (node/edge counts, partial parses), Argus latest review verdict per repo (pass/fail + top finding), multi-repo logos from gh. All read-only; failures degrade to "index missing", never throw.
- **R6 (privacy).** Dev/private filter defaults ON for single-user; shared views must never surface private totals. Private repos' stats cached locally only.

## Units

| ID | Work | Files | Test |
|---|---|---|---|
| U1 | Stats reader: roster (gh REST), size/languages/branches, PR windows (7d/MTD), Actions pass rate; async-stats cache + "updating" state | `apps/api/src/routes/repo-stats.ts`, stats cache migration | API tests: 7d-window counts, 10k-commit error path, cache hit |
| U2 | Floorplan grid: cards, toolbar sort/filter, visibility chips; Recharts sparkline per card (fixed 30-d window) | `apps/web/src/components/RepoCard.tsx`, `RepoGrid.tsx` | Playwright: sort by size/commits; chip filter hides private |
| U3 | Detail drill-down: heatmap, plan cards from `docs/plans/` frontmatter, CI pass rate, open PRs | `apps/web/src/components/RepoDetail.tsx`, plan parser | Playwright: click → plan status pills (draft/landed/superseded) |
| U4 | Health signals: CBM presence/staleness, Argus verdicts, gh last activity join | `apps/api/src/routes/repo-health.ts` | API tests: missing index → "not indexed", stale flag on partial parses |
| U5 | Visibility toggles + sharing rules (private never in shared view) | `apps/web` settings, API `?visibility=` | Tenancy tests: private totals rejected in shared scope |

## Non-goals

- No live patching of remote repos; no billing/marketplace; no cross-repo timeline in v1; no new design system (Floorplan + Tremor-pattern tiles only).

## Risks

- Stats endpoint 202/async for large repos: cache TTL + explicit "updating" required, never fake a number.
- plan-status parsing needs a frontmatter linter (reuse `test_docs_lint`-style rule) or statuses drift.
- gh rate limits with 50k req/h: roster fetch paginated, stats fetched on detail-open only.
