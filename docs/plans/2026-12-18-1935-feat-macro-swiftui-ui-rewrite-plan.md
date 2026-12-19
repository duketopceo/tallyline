---
title: Macro.com + SwiftUI UI Rewrite, Workspace Simplification & Portfolio Roadmap Matrix
status: in_progress
date: 2026-12-18
scope: MS
---

# Macro.com + SwiftUI UI Rewrite Plan

Align Tallyline's web UI and design tokens with a flat, calm Apple/SwiftUI + Linear + Macro.com aesthetic (sourced from `VoltAgent/awesome-design-md` `apple` and `linear.app` specs and `duketopceo/macro` task patterns), simplify the workspace shell, elevate the per-repo portfolio and roadmap matrix, and ship P0 Linear/Macro task interactions.

All edits strictly comply with Silver Lining's zero-tolerance `lint:design` rules (no raw hex/rgb colors, no gradients, no backdrop-blur/glassmorphism, semantic `--sl-*` tokens only, `tabular-nums` for numbers, scale-locked typography, and full Web + Swift token parity).

## Units

### U1. Silver Lining Token & Theme Refresh
Update `packages/silver-lining/src/themes.ts` and `packages/silver-lining/src/scale.ts` (obsidian dark canvas inspired by Linear `#010102`/`#0f1011`, crisp parchment light canvas inspired by Apple `#f5f5f7`/`#ffffff`, tight negative display tracking, refined accent targets) and regenerate CSS, Tailwind theme, `tokens.json`, `tokens.generated.ts`, and SwiftUI tokens so `test:token-parity` and `test:contrast` pass cleanly.

### U2. Landing Page Rewrite
Refresh `apps/web/components/landing/landing.tsx` with an Apple/Macro gallery cadence: crisp sticky header, tight display hero with single primary CTA and self-host command, clean alternating product showcase frames (Issue Board + Peek, Live Per-Repo Roadmap Sync, AI Agent Dispatch), and streamlined footer.

### U3. App Shell & Workspace Simplification
Simplify `apps/web/lib/sidebar-nav.ts` into 3 focused groups (`Inbox`, `Work`, `Repos & Projects`) plus `Settings` for admins, uniting triage/review/inbox signaling without breaking existing routes or deep links. Refine `apps/web/components/app/shell.tsx` with crisp hairline framing and compact SwiftUI/Macro split-pane rhythm.

### U4. Per-Repo Portfolio Matrix & Unified Repo Workspace
Upgrade `apps/web/components/portfolio-overview.tsx` into a dense, scannable Portfolio Matrix table/list showing repo sync state, progress bars, open/in-progress/done counts, active agent runs, and direct links to each repo project's Follow workspace.

### U5. P0 Linear & Macro Tasks Features
Add in-place List/Board toggle and client-side Grouping (`none`, `status`, `priority`, `project`, `assignee`) plus enhanced bulk selection & floating batch action bar (`s`, `p`, `a`, `l`, `Esc`) on `/issues`, and add inline `@-link` mention/issue/PR preview pills in comments and descriptions (`apps/web/components/rich-links.tsx`).

### U6. Verification & PR
Run `pnpm typecheck`, `pnpm lint`, `pnpm lint:design`, `pnpm test:contrast`, `pnpm test:token-parity`, and targeted Vitest suites; open PR on `duketopceo/tallyline`.
