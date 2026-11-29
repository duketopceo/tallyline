---
title: "Tallyline Design v1: redesign for following agents, unified and test-enforced - Plan"
type: feat
date: 2026-11-29
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# Tallyline Design v1: redesign for following agents, unified and test-enforced - Plan

---

## Goal Capsule

- **Objective:** The owner opens Tallyline on web or iPhone and can follow every agent run without leaving one screen. Per project, that screen shows the plan units and their status, live runs, their PRs and CI, the roadmap phase, and the shipped versions. Every surface on both platforms uses one design contract, and CI fails when a screen breaks it.
- **Means:** Contract-first redesign. DESIGN.md v1 is written first, one token source feeds both platforms, one control kit per platform replaces every ad-hoc control, and a per-project Follow screen is built on existing data. Lint rules, Playwright layout gates and iOS UI audits enforce the result (KTD1, KTD4, KTD6, KTD9).
- **Authority hierarchy:** owner rules in the Product Contract (R-IDs) > DESIGN.md v1 once U1 merges > this plan's KTDs > existing code conventions (`AGENTS.md`, `apps/web/AGENTS.md`, `apps/ios/README.md`).
- **Execution profile:** one PR per unit, each merged before the next starts (R30). Merge order is U1, U2, U3, U4, U7, U5, U6, U15, U8, U11, U9, U10, U12, U13, U14, so Follow ships on both platforms before the bulk migration. Each PR runs the full review pipeline.
- **Stop conditions:**
  - A unit cannot pass `lint:design`, `test:contrast` or `test:token-parity` without a colour outside the token generator.
  - The Follow data needs a GitHub App permission change that the owner has not granted, and no degraded state can stand in (KTD8 defines the degraded state, so this stops only if that state is rejected in review).
  - A settled decision below turns out infeasible.
- **Tail ownership:** U14 owns the release tags. Deploys happen only through `deploy.yml` on merge, and iOS builds only through `ios-release.yml`.

---

## Product Contract

### Summary

Rebuild Tallyline's information architecture around following agents. Each project gets a Follow screen as its landing page: plan units with status, live runs, PRs with CI, the roadmap phase and versions. Issues, boards, roadmap and settings move around it. DESIGN.md becomes a versioned v1.0.0 contract. One token source and one control kit serve web and iOS. Static rules, rendered screenshot gates and iOS UI audits enforce the contract. The release ships as DESIGN.md 1.0.0, a `design-v1.0.0` GitHub release and an iOS minor version through TestFlight.

### Problem Frame

The owner's main job in Tallyline is following agents through `ce-plan`, `ce-work`/`lfg` runs, the roadmap and versioned releases. Today that information is spread across issue detail (per-issue sessions), the roadmap pulse (merge ticker), the portfolio overview (counts) and GitHub itself. No screen answers "what are my agents doing on this project, and what shipped?". Plan units exist only as imported issues. CI and releases are not visible at all.

The UI has also drifted. The web app has about 207 raw `<button>` elements across 60 files, and button classes are duplicated in `components/settings/ui.tsx` and `components/account/ui.tsx`. Only 5 routes have an `error.tsx`. iOS has no shared button style and no shared empty, loading or error state. DESIGN.md is still `version: alpha`, and its motion tokens (90/140/200 ms) break the owner's 120–180 ms rule. Existing gates catch raw colours and off-scale fonts only.

### Key Decisions

- **Redesign the IA around following agents, not a reskin.** (session-settled: user-directed — chosen over a reskin of the existing IA: the owner said "redesign for it", and following agents is the main job.) Governs R1, R2, R3.
- **Keep the brand.** The name, the glint glyph for agent provenance, the 4-colour status semantics, dark-first with a light theme, and the dense operator UI stay. (session-settled: user-directed — chosen over a full rebrand: brand continuity.) Governs R7, R8.
- **DESIGN.md is rewritten as the v1 contract before any screen is built, and every later unit is checked against it.** (session-settled: user-directed — chosen over designing in code first: contract-first enforcement.) Governs R6, R9.
- **The Follow screen uses existing data sources first.** (session-settled: user-directed — chosen over new backend data sources first: reuse the GitHub integration, plan import and agent sessions.) Governs R3, R4, R5.
- **One PR per unit, each merged before the next.** (session-settled: user-directed — chosen over one large PR: reviewable increments.) Governs R30.
- **Enforcement is automated.** It uses lint and static rules, Playwright desktop and mobile layout checks, and iOS UI tests. (session-settled: user-directed — chosen over manual review only: the owner asked for a "test enforced" release.) Governs R22–R27.
- **The release is DESIGN.md 1.0.0, a web release tag and an iOS bump through the existing workflow, with no App Store review submission.** (session-settled: user-directed — chosen over an App Store submission: owner scope.) Governs R28, R29.
- **No paid or live model calls. Fixtures only. Deploys only from git workflows.** (session-settled: user-directed — chosen over live calls or local deploys: cost and safety.) Governs R31.

### Requirements

**Information architecture and the Follow screen**

- R1. Each project's landing page is the Follow screen, on web (`/projects/[id]`) and iOS (Projects → project).
- R2. Navigation is reorganised around following agents. The web sidebar leads with a Following section (projects with live and waiting badges), then Work, Planning and Settings. iOS tabs are Following, Issues, Review and Search. On iOS, Roadmap opens from the project Follow header and Settings from the profile button. The workspace overview lists projects with their live and waiting run counts.
- R3. The Follow screen shows six panels: plans with per-unit status, runs (live first, then recent), PRs, CI per PR, roadmap phase (milestones), and versions (releases or tags).
- R4. A run waiting for input (`awaitingInput`) is pinned at the top of the Follow screen with its question. Selecting it opens the run detail, which hosts the existing session timeline and its answer flow, so the owner answers without leaving Follow.
- R5. Each panel loads, empties and fails on its own. A GitHub failure never blanks the runs, PRs or plans panels, which come from Tallyline's database.

**Design contract and tokens**

- R6. DESIGN.md is rewritten as the v1 contract. It covers IA, layout, tokens, the control kit, states, motion, typography, the iOS mapping and the enforcement map. It carries `version: 1.0.0-rc.1` until U14 sets `1.0.0`.
- R7. Typography is Atkinson Hyperlegible Next for UI and Commit Mono for IDs, timestamps, code and numeric columns, on web and iOS. Inter and Roboto are banned.
- R8. Colour follows the owner's budget: at most 4 neutral surface steps per screen. Saturated colour is used only for primary actions, active selection, focus and status badges. No purple or indigo gradients and no glassmorphism in content.
- R9. Motion is 120–180 ms with `cubic-bezier(0.2, 0, 0, 1)`, for state changes only. Nothing animates on mount except an opacity-only skeleton pulse. No springs or bounce. Reduced motion is honoured.
- R10. One token source (`packages/silver-lining`) generates web CSS, the Tailwind `@theme` block and Swift tokens for colour, spacing, radius, type and motion. CI fails on drift.

**Control kit and migration**

- R11. A web control kit in `packages/silver-lining` provides:
  - buttons in primary, secondary, ghost and danger variants, in small and medium sizes, with default, hover, active, focus-visible, disabled and loading states;
  - an icon button, text input, textarea, select, checkbox and menu;
  - a row and a table with `tabular-nums`;
  - a hairline section;
  - skeleton, empty and error states.
- R12. A SwiftUI kit in `TallylineDesign` provides button styles, an icon button, a field (single and multi-line), a row, a section, a menu wrapper, toggle and picker styles, and skeleton, empty and error states. Native `Picker`, `Toggle` and `Menu` are allowed only through the kit styles and wrappers.
- R13. Every web surface uses the kit. No raw `<button>`, `<input>`, `<select>` or `<textarea>` remains outside the kit.
- R14. Every iOS screen uses the kit. No `Button` uses a system button style outside the kit.
- R15. Every async view has explicit loading (a skeleton that matches the layout), empty and error states. The error state shows the reason and a retry.
- R16. Surfaces are flat. Hairline dividers separate rows. No card sits inside another card, and no shadows appear outside overlays.
- R17. Desktop has no horizontal scroll. Tables and timestamps use tabular numerals.
- R18. Every interactive control is keyboard operable and shows a focus-visible ring. Lists support j/k, Enter and Esc.
- R19. Decorative icons beside headings and nav labels are removed. Charts use token colours, custom tooltips, minimal gridlines and direct labels.
- R20. Layout is dense: master-detail panes, a sticky toolbar and compact rows (32–40 px on pointer layouts). Touch layouts keep a 44 pt minimum hit region and get their density from type and spacing. No bento grids.

**Audit**

- R21. A written audit lists every web route, iOS screen, async state and control. Each entry is scored against DESIGN.md v1 and the nine owner rules, and the audit drives U8–U12.

**Enforcement**

- R22. Lint rules fail on:
  - raw colours outside tokens;
  - nested cards, and shadows outside overlays;
  - gradients and `backdrop-filter` in content;
  - Inter or Roboto;
  - missing `tabular-nums` on numeric columns;
  - async views without all three states;
  - interactive controls without focus-visible;
  - off-budget motion.
  
  DESIGN.md's Enforcement Map names the rules that stay review-only: the 4-neutral-step budget per screen and decorative icons.
- R23. Raw controls outside the kit fail lint on web (R13) and in the iOS source lint (R14).
- R24. A Playwright gate renders every primary screen at 1440×900 and 390×844, in dark and light. It fails on:
  - page overflow;
  - clipped text without a title;
  - unloaded token fonts;
  - visible controls outside the kit (no `data-sl-control` ancestor);
  - pointer-layout rows taller than 40 px;
  - axe violations.
- R25. The Playwright gate forces the loading, empty and error states of each Follow panel and fails on a centred spinner or a blank container.
- R26. iOS UI tests open every primary screen from fixtures. They run an accessibility audit and attach screenshots. The audit covers clipped text, Dynamic Type, hit regions and element descriptions. Contrast is excluded because `ContrastTests` covers it at the token level.
- R27. These gates run in CI on every PR that touches their surface.

**Release and process**

- R28. U14 sets DESIGN.md to `version: 1.0.0`, adds a design changelog, and publishes a `design-v1.0.0` GitHub release.
- R29. U14 releases a new iOS minor version through `ios-release.yml` as it normally runs, ending at TestFlight.
- R30. Each unit ships as one PR, merged before the next starts.
- R31. Tests use fixtures only. They make no live model calls and no live GitHub calls.

### Acceptance Examples

- AE1. Covers R4. Given a run moves to `awaitingInput`, when its event arrives on the workspace stream, then the Follow screen shows it pinned at the top with the question text, and the project row in the sidebar shows a waiting badge.
- AE2. Covers R3, R5. Given the GitHub App lacks `checks: read`, when the PRs panel renders, then each PR shows "CI unavailable — permission". The server does not retry per PR, and the plans, runs and PRs panels are unaffected.
- AE3. Covers R3. Given a plan was imported and later re-imported without U4, when the Follow screen loads, then U4's orphaned issue shows "removed from plan". The plan header shows the source path, the sha of the latest import and its time.
- AE4. Covers R3. Given a run is on an issue that no plan imported, when the project loads, then the run appears under "Runs outside a plan" with its status and last activity.
- AE5. Covers R5. Given the iOS app is offline, when the owner opens Follow, then the last snapshot renders marked "as of <time>", CI and versions show an offline state, and nothing is editable.
- AE6. Covers R3. Given a project has no bound repo, when Follow loads, then one "Bind a repo" call to action replaces the CI and versions panels, and plans, runs and PRs still render.

### Scope Boundaries

- No new design language beyond the owner rules. The brand stays (see Key Decisions).
- No App Store review submission.
- No pixel-baseline visual regression suite. Gates assert layout facts, not pixels (KTD9).
- No in-app plan import UI. Import stays on the CLI and MCP. Follow shows import state only, and its empty plans panel tells the owner how to import.
- No marketing landing redesign beyond moving it onto the kit and tokens. The owner's rules target app UIs.

### Deferred to Follow-Up Work

- A "re-import needed" freshness check that compares the latest import sha with the repo's current sha. It needs another GitHub read, and the Follow screen already shows the import sha and time.
- Automatic plan import when a `docs/plans/` file changes on push. Today a `ce-plan` document reaches Tallyline through the CLI or MCP import.
- An owner dogfood pass on one real project after U8. It is recorded as an owner check in the progress file, not a pipeline gate, because the pipeline runs hands-off.

- Push deep links into a specific run. Today the push payload carries only kind and badge, so a push opens the Follow tab. Carrying an entity id needs a push-relay protocol change.
- Webhook ingestion of `check_suite` and `release` events. U7 reads CI and releases on demand with caching, and ingestion can replace that later.
- Cross-workspace waiting badges. Badges cover the active workspace only.
- Offline delta sync for sessions and milestones on iOS. U11 caches the last snapshot instead.

### Dependencies

- **Feed path.** A `ce-plan` document becomes a Follow plan through the existing `import plan` CLI or MCP tool. A `ce-work`/`lfg` run appears as an agent session when it runs through a Tallyline dispatch or the Tallyline agent plugin. Runs made outside Tallyline appear only as PR links. U1 documents this path in DESIGN.md's Follow section.
- GitHub App permission `checks: read` for live CI. U7 adds it to the App manifest for new installs. Existing installs need the owner to approve the new permission on GitHub. Until then CI shows the degraded state (KTD8).
- The `ios-release.yml` run needs the self-hosted Mac runner online and an owner approval on the `testflight` environment.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Write DESIGN.md v1 in place, keeping its YAML front matter and section skeleton.** `packages/silver-lining/test/design-md.test.ts` pins DESIGN.md to the generator, so the rewrite keeps the token front matter machine-checked and changes the prose sections, the IA and the motion table. It adds new sections for IA, the control kit, states, iOS mapping and the enforcement map. Rewriting from scratch would break the pin and the existing contrast audit. Governs R6.
- KTD2. **Retune motion tokens to the owner's budget, in the same PR as the contract.** `fast`/`base`/`slow` become 120/150/180 ms on one easing, `cubic-bezier(0.2, 0, 0, 1)`. The old `ease-out` curve and the 200 ms overlay value are removed. iOS `MotionToken` moves to `timingCurve(0.2, 0, 0, 1)` and drops springs, and `SourceLintTests` drops its spring allowance. Doc and tokens must land together because of the KTD1 pin. Governs R9.
- KTD3. **Render the mock screens from the real app.** U2 adds a non-production design route in `apps/web` that renders the v1 screens from typed fixtures, using real tokens and kit-shaped markup. `tools/e2e` screenshots it at both viewports and both themes into `docs/design/v1/mocks/`. Mocks then use the same CSS pipeline the migration uses, so they cannot promise something the tokens cannot deliver. The route returns 404 when `NODE_ENV` is production.
- KTD4. **Extend the existing generator; do not build a second pipeline.** `src/emit.ts` already writes CSS and `SilverLiningTokens.generated.swift`, and `scripts/token-parity.ts` already hash-checks both in CI. U4 adds spacing, radius, type and motion to `tokens.json` and the generator. It emits a generated Tailwind `@theme` file that `apps/web/app/globals.css` imports, replacing the hand-written aliases, and it extends parity to that file and to the new Swift output. Governs R10.
- KTD5. **The web kit lives in `packages/silver-lining` as a `react` subpath export.** React is a peer dependency, and the package builds the subpath with tsc like today. The kit replaces `primaryBtn`/`ghostBtn`/`dangerBtn`/`field` in both `ui.tsx` copies, the duplicated `Panel` and `Notice`, and the state helpers in `components/primitives.tsx`. Screens keep `components/app/icons.ts` as their only icon import. Governs R11.
- KTD6. **The Follow screen is a single project read model, `GET /v1/workspaces/:ws/projects/:id/follow`.** It returns:
  - plans, from the new `plan_imports` record plus the imported-plan external refs (KTD16);
  - runs, from agent sessions joined through `issueId` to the project;
  - PRs, from session `pullRequests` plus `pr-links`;
  - milestones;
  - the project's bound repos, meaning `github_repos` rows with this `projectId`, `enabled = true` and a non-null `installationId`.
  
  One constant-count query set follows the portfolio pattern in `services/portfolio.ts`. GitHub-backed data — CI and versions — comes from separate endpoints (`…/follow/ci`, `…/follow/versions`), so a GitHub failure cannot fail the core read. Every handler resolves the project with `getWorkspaceProject` first. The endpoints are members-only, and agent keys get 403. Existing session routes restrict agent keys to their own sessions, and this view spans all agents. The portfolio read gains per-project `liveRuns` and `waitingRuns` counts for the sidebar badges and the overview. Governs R2, R3, R5.
- KTD7. **Live updates refetch on stream events; there is no new transport.** Session changes already write `events` rows with `entityType: "issue"` and `after.sessionId` (`services/agent-sessions.ts` `feed`). The web Follow client refetches the core read, debounced, when a matching event for one of the project's issues arrives on the existing SSE stream (`components/app/live.tsx`). iOS refetches when the screen appears, on pull-to-refresh and on its existing foreground sync.
- KTD8. **GitHub reads are on demand, cached, permission-aware and limited to bound repos.**
  - Inputs come only from the server. The PR set is derived from the project. PR URLs are parsed with a strict `https://github.com/{owner}/{repo}/pull/{n}` pattern and kept only when the repo is a bound repo (KTD6). The endpoints accept no repo, sha or URL parameters.
  - The reads reuse the existing installation-token and fetch helpers in `services/github-sync.ts`, through an injectable fetch.
  - Cache keys always include `installationId`. Pending CI results are cached for 60 s, and terminal results and releases for 10 min.
  - A 403 that names a missing permission caches a "permission" result per installation and repo for 10 min. A 403 or 429 carrying rate-limit headers is treated as rate-limited and returns the last cached value with an "as of" time.
  - CI states per PR are: unavailable (permission), no checks, pending, failing, passing and error. Endpoint-level states are `no-repo` and `error`.
  - Versions are grouped by tag prefix. The `v*` series leads, and `ios-v*`, `design-v*` and other series collapse under a secondary label.
  - Only `https://github.com` URLs are emitted, and release notes are plain text.
  - U7 adds `checks: read` to the App manifest in `routes/github.ts` for new installs.
  
  Governs R3, R5.
- KTD9. **Gates assert layout facts, not pixels.**
  - Web: Playwright specs in `tools/e2e` run against the existing real-API and seed stack. They check overflow (`scrollWidth > clientWidth`), clipped text without a title, token faces loaded via `document.fonts`, and default-styled controls. `page.route` forces the panel state matrix on the BFF follow routes.
  - iOS: XCUITests run in a fixture launch mode, call `performAccessibilityAudit` (which includes clipped text, contrast, Dynamic Type and hit region) on each primary screen, and attach screenshots.
  
  Pixel baselines would flake on simulator and font-rendering drift, and the frontend-polish plan already rejected a visual-regression suite. Governs R24–R26.
- KTD10. **Follow panels load client-side through BFF routes.** `app/api/projects/[id]/follow{,/ci,/versions}` proxy to the API. Panels can then load independently, show their own skeletons, refetch on stream events, and be forced into states with `page.route` in tests. The page shell server-renders the project header only. Governs R5, R25.
- KTD11. **Bundle the brand fonts on iOS.** Atkinson Hyperlegible Next and Commit Mono, both under the OFL, are added to the app and widget resources through `UIAppFonts`. They are used through `Font.custom(_:size:relativeTo:)`, so Dynamic Type still scales them. This replaces system SF, which the frontend-craft rules treat as an unchosen platform default. Governs R7.
- KTD12. **New lint rules join the existing ratchet before migration starts.** U15 authors every new rule and gate in ratchet mode, with per-file baselines, after the kits exist and before U8.
  - Web rules extend the `silver-lining` ESLint plugin and `scripts/lint-design.ts`. `apps/web/lint-design-allowlist.json` keeps per-file counts that may only fall.
  - iOS rules extend `Tests/TallylineCoreTests/SourceLintTests.swift`.
  
  U8–U12 drive counts to zero, and U13 only flips every rule to zero tolerance and deletes the allowlist. Rules that need structure (async states, nested cards) use AST checks on known component names, not regexes. Governs R22, R23.
- KTD13. **Unit status comes from the matched issue state, with two extra states.** backlog/todo map to *queued*, in_progress to *running*, in_review to *in review*, done to *done*, and canceled/duplicate to *dropped*. The extra states are:
  - *not imported*: the latest import lists the unit, but no issue carries its plan ref.
  - *removed from plan*: an issue carries a plan ref whose unit is absent from the latest `plan_imports` record for that path.
  
  An issue moved to another project keeps reporting its state, marked `movedTo`. DESIGN.md (U1) maps every unit, run and CI state to one of the 4 status colours or neutral, always with a text label.
  
  Governs R3.
- KTD14. **The web release tag is `design-v1.0.0`, not `v*`.** `publish.yml` publishes npm packages and images on `v*` tags and requires matching package versions, so a design release must not use that scheme. iOS uses the next `ios-v` minor tag, which runs `ios-release.yml` as it normally does. Governs R28, R29.
- KTD16. **Persist each plan import as a `plan_imports` row.** The row holds workspace, project, source repo, path, sha, unit-id list and import time, and the apply path in `services/plan-import.ts` writes it. "Latest import" is the newest row per (project, repo, path). Plans imported before this change show no import record until their next import, and their units fall back to ref-only status. Today the sha lives only in event payloads, and nothing records which units an import contained. Governs R3.
- KTD17. **The Follow screen has one master-detail structure on every platform.**
  - Runs appear only in the Runs panel, grouped by plan and unit, with "Runs outside a plan" last.
  - The Plans panel shows unit status, with a live-run badge that selects that run.
  - The detail pane renders a run (the session timeline with its answer flow), a unit (goal, files, issue, runs, PRs) or a PR (checks, linked unit, runs). With nothing selected, it shows the pinned run, else the newest live run, else a project summary. It is never blank.
  - The deep link is `?sel=run:<id>`, `?sel=unit:<planPath>:<unitId>` or `?sel=pr:<repo>#<n>`. Mobile pushes it as a route.
  - A toolbar indicator shows stream state and the last refresh time. Refetches keep rows visible. A failed refetch shows an inline stale banner with retry.
  - A polite live region announces newly pinned runs.
  
  Governs R3, R4, R5, R18.
- KTD15. **The default appearance stays "system". Dark stays the reference theme.** "Dark-first" means dark is designed and gated first and stays the e2e default. Forcing dark on light-mode users would be a behaviour change the owner did not ask for. Governs R8.

### High-Level Technical Design

Sequencing of PRs:

```mermaid
flowchart LR
  U1[U1 DESIGN.md v1 + motion] --> U2[U2 in-app mocks]
  U2 --> U3[U3 audit]
  U3 --> U4[U4 token pipeline]
  U4 --> U7[U7 follow API]
  U7 --> U5[U5 web kit]
  U5 --> U6[U6 SwiftUI kit + fixture mode]
  U6 --> U15[U15 rules + gates, ratchet mode]
  U15 --> U8[U8 web IA + Follow]
  U8 --> U11[U11 iOS IA + Follow]
  U11 --> U9[U9 web work surfaces]
  U9 --> U10[U10 web settings/auth/legal]
  U10 --> U12[U12 iOS screens]
  U12 --> U13[U13 zero tolerance]
  U13 --> U14[U14 release]
```

The PRs merge strictly in the order the diagram shows (R30). U-IDs are stable labels, not the merge order.

Follow data flow:

```mermaid
flowchart TB
  subgraph DB[Tallyline Postgres]
    IR[issue_external_refs plan + github_pr]
    AS[agent_sessions]
    IS[issues]
    MS[milestones]
    RP[github_repos projectId binding]
    PI[plan_imports]
    EV[events]
  end
  GH[(GitHub REST via installation token)]
  API1["GET …/follow (core)"]
  API2["GET …/follow/ci"]
  API3["GET …/follow/versions"]
  IR --> API1
  AS --> API1
  IS --> API1
  MS --> API1
  RP --> API1
  PI --> API1
  GH -->|cached, permission-aware| API2
  GH -->|cached| API3
  API1 --> BFF[apps/web app/api/projects/id/follow*]
  API2 --> BFF
  API3 --> BFF
  BFF --> WEB[Follow screen panels]
  EV -->|SSE| WEB
  API1 --> IOS[iOS FollowView via TrackerClient]
  API2 --> IOS
  API3 --> IOS
```

Unit status state machine (KTD13):

```mermaid
stateDiagram-v2
  [*] --> NotImported: no issue has plan ref
  NotImported --> Queued: import creates issue
  Queued --> Running: issue in_progress
  Running --> InReview: issue in_review
  InReview --> Done: issue done
  Running --> Dropped: canceled or duplicate
  Queued --> Dropped
  InReview --> Dropped
  Done --> RemovedFromPlan: re-import omits unit
  Queued --> RemovedFromPlan
  Running --> RemovedFromPlan
  InReview --> RemovedFromPlan
  Dropped --> RemovedFromPlan
```

Run grouping on the Follow screen, directional:

```text
pinned:   status = awaitingInput                     (always first, with question)
live:     status in {pending, active, stopping}      (stale-pending > 15 min shown as "stuck")
recent:   status in {complete, error, stale}, endedAt within 24 h
grouping: by plan → unit when the run's issue carries a plan ref, else "Runs outside a plan"
```

### Assumptions

- The `elicitation` activity carries the question text the pinned run displays. If the field is absent, the pinned row shows "waiting for input" and links to the session.
- The iOS fixture mode built in U6 is a debug-only launch argument (`-TallylineFixtureMode`). It injects a stub `TrackerClient` that serves bundled fixture JSON and a signed-in session, with no paired server.
- The self-hosted iOS release runner and its `testflight` approval behave as documented in `docs/releasing.md`.

### Risks

| Risk | Mitigation |
|---|---|
| Web migration PRs grow too large to review | Split by directory (U9 work surfaces, U10 settings, auth and legal). Use scripted codemods for mechanical swaps and keep behaviour changes out of mechanical PRs |
| Retuned motion shifts many transition sites at once | Motion-only token change in U1. Radius, type and spacing values are unchanged in U4, only re-sourced from tokens |
| GitHub rate limits on CI and versions reads | KTD8 caching. Only visible PRs are looked up. The last value is served with an "as of" time |
| iOS fonts break widget extension size or API-only rules | Fonts ship as resources only. The widget uses the same `Font.custom` helper and checks extension-safe APIs |
| Simulator drift makes iOS UI tests flaky | No pixel baselines. Audits assert accessibility facts. U6 pins the simulator device and runtime in `ios.yml` before the first new UI test. U6 records and justifies any audit type it excludes |
| Ratchet lint blocks unrelated PRs mid-migration | U15 baselines current counts. Counts may only fall. U13 removes the allowlist after U8–U12 reach zero |
| New AST rules raise false positives | Every rule ships with valid and invalid fixtures in U15. A false positive is fixed in the rule, not allowlisted |

### Sources

- `docs/plans/2026-10-31-1412-feat-frontend-polish-neutral-theme-plan.md`: token generator, ratchet allowlist, rejection of pixel visual regression.
- `docs/plans/2026-11-09-1400-feat-portfolio-overview-plan.md` and `apps/api/src/services/portfolio.ts`: constant-query read-model pattern.
- `docs/plans/2026-11-09-1600-feat-face-lift-sidebar-chrome-landing-plan.md` and `apps/web/lib/sidebar-nav.ts`: sidebar as data, `g` hint parity test.
- `docs/import.md`, `packages/types/src/plan.ts`, `apps/api/src/services/plan-import.ts`: plan units and refs.
- `apps/api/src/services/agent-sessions.ts`, `apps/api/src/db/schema.ts` (`agentSessions`): run states and event emission.
- `docs/github-sync.md`: current App permissions (`issues: write`, `pull_requests: read`, `contents: read`, `metadata: read`).
- `tools/e2e/scripts/shoot.mjs`, `tools/e2e/playwright.config.ts`: screenshot harness and seed stack.
- `apps/ios/README.md`, `.github/workflows/ios.yml`, `.github/workflows/ios-release.yml`, `docs/releasing.md`.
- Owner frontend rules (2026-11-29) and luke-agents `_LUKE/frontend-craft/SKILL.md`: the nine rules, their "Fail if" checks and the screenshot gate. U1 cites them in DESIGN.md.

---

## Implementation Units

### Unit Index

| U-ID | Title | Key files | Depends on |
|---|---|---|---|
| U1 | DESIGN.md v1 contract, IA and motion retune | `DESIGN.md`, `docs/design/silver-lining.md`, `packages/silver-lining/tokens.json`, `apps/ios/Sources/TallylineDesign/Motion.swift` | — |
| U2 | In-app mock screens and screenshots | `apps/web/app/(design)/design/mocks/**`, `tools/e2e/scripts/shoot-mocks.mjs`, `docs/design/v1/mocks/` | U1 |
| U3 | Surface and control audit | `docs/design/v1/audit.md`, `tools/design-audit/` | U2 |
| U4 | One token source for all categories | `packages/silver-lining/src/emit.ts`, `scripts/token-parity.ts`, `apps/web/app/globals.css` | U3 |
| U5 | Web control kit | `packages/silver-lining/src/react/**` | U7 |
| U6 | SwiftUI control kit, fonts and fixture mode | `apps/ios/Sources/TallylineDesign/Kit/**`, `apps/ios/xtool.yml`, `.github/workflows/ios.yml` | U5 |
| U7 | Follow read model and GitHub reads | `apps/api/src/routes/follow.ts`, `apps/api/src/services/follow*.ts`, `apps/api/src/db/schema.ts` (`plan_imports`) | U4 |
| U8 | Web IA, shell and Follow screen | `apps/web/lib/sidebar-nav.ts`, `apps/web/app/(app)/projects/[id]/**`, `apps/web/components/follow/**` | U15 |
| U9 | Web work surfaces onto the kit | `apps/web/app/(app)/{issues,board,triage,review,roadmap,cycle,insights,activity,notifications,my-issues,support,welcome}/**` | U11 |
| U10 | Web settings, account, auth, legal and landing onto the kit | `apps/web/app/(app)/settings/**`, `apps/web/app/(auth)/**`, `apps/web/app/(legal)/**` | U9 |
| U11 | iOS IA and Follow screen | `apps/ios/Sources/tallyline_ios/Follow/**`, `Shell/ShellView.swift` | U8 |
| U12 | iOS screens onto the kit | `apps/ios/Sources/tallyline_ios/**` | U10 |
| U13 | Enforcement at zero tolerance | `apps/web/lint-design-allowlist.json` (deleted), `.github/workflows/{check,ios}.yml` | U12 |
| U14 | Versioned design release | `DESIGN.md`, `docs/design/CHANGELOG.md`, `CHANGELOG.md` | U13 |
| U15 | Lint rules and gates in ratchet mode | `packages/silver-lining/eslint/rules/**`, `tools/e2e/tests/design-gate.spec.ts`, `apps/ios/UITests/DesignGateTests.swift` | U6 |

Merge order: U1, U2, U3, U4, U7, U5, U6, U15, U8, U11, U9, U10, U12, U13, U14.

### U1. DESIGN.md v1 contract, IA and motion retune

- **Goal:** DESIGN.md becomes the v1 contract that every later unit is checked against.
- **Requirements:** R6, R7, R8, R9, R2 (IA section). Settled owners: KTD1, KTD2, KTD15.
- **Dependencies:** none.
- **Files:**
  - Modify: `DESIGN.md`, `docs/design/silver-lining.md`, `packages/silver-lining/tokens.json` (motion), `packages/silver-lining/src/` motion emit paths, `packages/silver-lining/silver-lining.css` (regenerated), `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift` (regenerated), `apps/ios/Sources/TallylineDesign/Motion.swift`, `apps/ios/Tests/TallylineCoreTests/SourceLintTests.swift`.
  - Test: `packages/silver-lining/test/design-md.test.ts`, `packages/silver-lining/test/generator.test.ts`.
- **Approach:**
  1. Front matter: `version: 1.0.0-rc.1`. Rewrite `description` around following agents.
  2. Add the sections below, each binding the owner rule it enforces by number:
     - Information Architecture: the Follow-first nav for web and iOS, the route map, and one deep-link shape, `/projects/:id?run=:sessionId`.
     - The Follow Screen: the KTD17 structure, the run grouping, the keyboard map and the feed path (see Dependencies). It includes a status table that maps every unit, run and CI state to a status colour or neutral, with its text label. It also includes a per-panel table giving the empty message, the call to action (the plans panel explains CLI and MCP import) and the source of the error reason.
     - Control Kit: variants, sizes, states and anatomy for each control in R11.
     - States: the skeleton, empty and error anatomy, and the 44 pt touch hit-region rule (R20).
     - iOS Mapping: tokens to SwiftUI, and Dynamic Type with bundled fonts (KTD11).
     - Enforcement Map: which gate enforces which rule, and which rules stay review-only (R22).
  3. Rewrite Motion to the KTD2 table and delete the spring guidance. Rewrite Components to point at the kit. Remove "Known Gaps" entries that v1 closes.
  4. Retune the motion tokens, regenerate the outputs and update the iOS `MotionToken` and lint.
  5. Cite the frontend-craft skill's nine rules as external authority. Bind them; do not copy them.
- **Patterns to follow:** existing DESIGN.md front matter; `docs/design/silver-lining.md` rule-doc numbering.
- **Test scenarios:**
  - `design-md.test.ts` passes with the new version and motion values, which match `tokens.json`.
  - The generator test asserts that every motion duration falls within 120–180 ms and every easing is `cubic-bezier(0.2, 0, 0, 1)`.
  - `SourceLintTests` fails on a fixture source that uses `.spring(` or `bounce:` anywhere, including `Motion.swift`, and passes on the retuned `Motion.swift`.
  - `test:token-parity` passes after regeneration.
- **Verification:** DESIGN.md reads as a complete contract with no "TBD" sections. `pnpm lint:design`, `pnpm test:contrast` and `pnpm test:token-parity` pass, and `swift test` passes in core-only mode.

### U2. In-app mock screens and screenshots

- **Goal:** Reviewed mock screens of the v1 design, rendered by the real web app, exist before any migration.
- **Requirements:** R6, R3 (Follow mock), R2. Settled owner: KTD3.
- **Dependencies:** U1.
- **Files:**
  - Create: `apps/web/app/(design)/layout.tsx` (the production `notFound()` guard for every child route), `apps/web/app/(design)/design/mocks/page.tsx` (index), `apps/web/app/(design)/design/mocks/[screen]/page.tsx`, `apps/web/lib/design-fixtures.ts`, `packages/types/src/follow.ts` (types and Zod schemas only; U7 implements them), `tools/e2e/scripts/shoot-mocks.mjs`, `docs/design/v1/mocks/*.png`, `docs/design/v1/mocks/README.md`.
  - Test: `apps/web/lib/design-fixtures.test.ts`, `tools/e2e/tests/design-mocks.spec.ts`.
- **Approach:**
  1. Mock screens: workspace overview, project Follow (desktop master-detail, plus the mobile pushed detail), Follow states (loading, empty, error, permission-denied CI, no repo), issues list, issue detail, board, roadmap and settings.
  2. Mocks use the U1 tokens with local markup shaped like the planned kit. U5 later replaces that markup with real kit components.
  3. The `(design)` layout calls `notFound()` in production builds, which covers every child route. Fixtures contain only invented names, repos and hosts, to satisfy the privacy scan.
  4. Screenshots cover 1440×900 and 390×844, dark and light, with the naming `<screen>-<width>-<theme>.png`.
  5. The iOS mocks are the 390-wide web renders. The README notes the SwiftUI mapping, and U11 captures real simulator screenshots.
- **Patterns to follow:** `tools/e2e/scripts/shoot.mjs` login and viewport loop; `apps/web/lib/portfolio.ts` typed shapes.
- **Test scenarios:**
  - Each fixture parses with the `packages/types` follow schemas. A schema test fails on a missing panel.
  - The `design-mocks` spec visits every mock at both viewports and asserts no document overflow.
  - Against a production build (`next build` and `next start`), both the mock index and a `[screen]` child return 404.
- **Verification:** `docs/design/v1/mocks/` holds the screenshot set, and the PR body embeds the key screens for review.

### U3. Surface and control audit

- **Goal:** A reproducible audit scores every web route, iOS screen, async state and control against DESIGN.md v1 and the nine owner rules.
- **Requirements:** R21.
- **Dependencies:** U2.
- **Files:**
  - Create: `docs/design/v1/audit.md`, `tools/design-audit/audit.ts` (static inventory: raw controls, inline button classes, `error.tsx`/`loading.tsx` coverage, iOS `Button(` styles, `ContentUnavailableView`/`ProgressView` use), `tools/design-audit/package.json`.
  - Test: `tools/design-audit/audit.test.ts`.
- **Approach:**
  1. Table per surface: route or screen, async states present, controls, the rules violated, and the owning migration unit (U8–U12).
  2. The script prints JSON counts. U9, U10 and U12 use them as a migration check for iOS and for route state coverage. The web rule counts come from `lint-design` once U15 lands.
  3. Keep the tool MIT-safe and in `tools/`. Do not import AGPL app code; read files as text.
- **Test scenarios:**
  - The script counts raw `<button>` correctly on a fixture file containing JSX, a string and a comment, and counts only the JSX.
  - It reports a route without `error.tsx` as missing its error state.
  - It counts an iOS fixture with `.buttonStyle(.borderedProminent)` as an ad-hoc button.
- **Verification:** `audit.md` lists all 50 web pages and about 28 iOS views, and every row has an owning unit.

### U4. One token source for all categories

- **Goal:** `tokens.json` drives colour, spacing, radius, type and motion for CSS, the Tailwind theme and Swift, and CI fails on drift.
- **Requirements:** R10. Settled owner: KTD4.
- **Dependencies:** U3.
- **Files:**
  - Modify: `packages/silver-lining/tokens.json`, `src/generator.ts`, `src/emit.ts`, `scripts/generate.ts`, `scripts/token-parity.ts`, `scripts/lint-design.ts` (read the font scale from tokens, not a hard-coded list), `apps/web/app/globals.css`, `apps/ios/Sources/TallylineDesign/Theme.swift` (radius and spacing from generated values).
  - Create: `packages/silver-lining/theme.generated.css` (Tailwind `@theme`).
  - Regenerate: `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift`.
  - Test: `packages/silver-lining/test/generator.test.ts`, `apps/ios/Tests/TallylineCoreTests/SilverLiningTokenTests.swift`.
- **Approach:**
  1. Spacing uses a 4 px base (4, 8, 12, 16, 24, 32). Keep the existing radius (4/6/8/10/14) and type (24/17/15/14/13/12/11) scales, now sourced from tokens.
  2. Swift output gains `SilverLiningSpacing`, `SilverLiningRadius`, `SilverLiningType` and `SilverLiningMotion` enums. `TallylineCore` stays pure Foundation.
  3. Parity hashes the generated Tailwind theme as well as the CSS and Swift.
  4. Replace the hand-written `@theme inline` aliases in `globals.css` with an import of the generated file.
- **Test scenarios:**
  - Changing a spacing value in `tokens.json` without regenerating fails `test:token-parity`, naming the drifted file.
  - The generated Swift compiles in core-only mode, and `SilverLiningTokenTests` asserts the spacing and radius values.
  - `lint:design` rejects an off-scale font size read from the token scale.
  - Tailwind utilities `p-3` and `rounded-md` resolve to token values in the built CSS (smoke check on `apps/web` build output).
- **Verification:** `pnpm test:token-parity` covers three outputs, the web app builds with no visual diff in the U2 mocks, and iOS tests pass.

### U5. Web control kit

- **Goal:** One React control kit replaces every duplicated control helper.
- **Requirements:** R11, R15, R16, R17, R18, R9. Settled owner: KTD5.
- **Dependencies:** U4.
- **Files:**
  - Create: `packages/silver-lining/src/react/{button,icon-button,input,textarea,select,checkbox,menu,row,table,section,skeleton,empty-state,error-state,index}.tsx`.
  - Modify: `packages/silver-lining/package.json` (`exports["./react"]` and `files`, React peer dependency, jsdom and `@testing-library/react` dev dependencies), `packages/silver-lining/tsconfig.build.json` and `tsconfig.json` (`jsx: react-jsx`), `packages/silver-lining/vitest.config.ts` (include `test/**/*.test.tsx` with a jsdom environment), `apps/web/next.config.ts` (`transpilePackages` if needed), `apps/web/components/settings/ui.tsx` and `apps/web/components/account/ui.tsx` (re-export from the kit, removing the duplicates), `apps/web/components/primitives.tsx` (state helpers delegate to the kit).
  - Test: `packages/silver-lining/test/react/*.test.tsx`.
- **Approach:**
  1. Every control has a `focus-visible` ring from tokens and a `data-sl-control` attribute, which the U15 gate uses to tell kit controls from raw ones.
  2. Button `loading` keeps the button's width and sets `aria-busy`. `disabled` uses `aria-disabled` for buttons that must stay focusable.
  3. `Table` sets `tabular-nums` and sticky headers, and allows horizontal scroll only inside a labelled container below the mobile breakpoint.
  4. `Skeleton` takes a shape that matches its layout, and its pulse is opacity-only.
  5. `ErrorState` requires a reason and a retry callback.
  6. `Menu` supports arrow keys, typeahead, Esc and focus return.
  7. U2's mocks swap their local markup for the kit in this PR.
- **Patterns to follow:** `components/app/ui.tsx` (Kbd, Skeleton), `components/picker*.tsx` keyboard handling.
- **Test scenarios:**
  - A Button renders each variant and size with no raw colour classes, a snapshot of the class list.
  - A `loading` Button sets `aria-busy` and ignores clicks.
  - Menu: ArrowDown moves the active item, Esc closes and returns focus to the trigger, and typing "de" focuses "Delete".
  - Table numeric columns carry `tabular-nums`.
  - ErrorState without a retry fails type-checking. A compile-time test file asserts this.
  - The settings and account pages render unchanged after the re-export (existing e2e `settings-*` specs pass).
- **Verification:** The package builds, apps/web type-checks, existing e2e passes and the U2 mock screenshots are regenerated.

### U6. SwiftUI control kit, fonts and fixture mode

- **Goal:** One SwiftUI kit replaces system button styles and ad-hoc states. The brand fonts ship on iOS. A fixture mode lets UI tests run without a server.
- **Requirements:** R12, R7, R15, R9. Settled owner: KTD11.
- **Dependencies:** U5.
- **Files:**
  - Create: `apps/ios/Sources/TallylineDesign/Kit/{TLButtonStyle,TLIconButton,TLField,TLRow,TLSection,TLMenu,TLToggleStyle,TLPickerStyle,TLSkeleton,TLEmptyState,TLErrorState,TLFont}.swift`, `apps/ios/Resources/Fonts/` (OFL font files and their licence texts), `apps/ios/Sources/tallyline_ios/App/FixtureMode.swift`.
  - Modify: `apps/ios/project.yml` and `apps/ios/xtool.yml` (resources and `UIAppFonts` for the app and widget), `apps/ios/scripts/xtool-testflight.sh` if it lists resources, `apps/ios/Info.plist`, `apps/ios/Sources/TallylineDesign/Theme.swift`, `apps/ios/UITests/TallylineUITestCase.swift` (a fixture-mode launch helper), `.github/workflows/ios.yml` (pin the simulator device and runtime).
  - Test: `apps/ios/Tests/TallylineCoreTests/SourceLintTests.swift` (kit allowance), `apps/ios/UITests/KitGalleryTests.swift`.
- **Approach:**
  1. `TLFont` maps the type tokens to `Font.custom(..., relativeTo:)`, and monospaced digits use Commit Mono.
  2. Button styles cover primary, secondary, ghost and danger, at small and regular sizes, with pressed, disabled and loading states.
  3. `TLSkeleton` uses `.redacted(reason: .placeholder)` with an opacity pulse and respects Reduce Motion.
  4. Add `FixtureMode`: a debug-only launch argument that injects a stub `TrackerClient` serving bundled fixture JSON, plus a signed-in session. The fixtures are bundled into the UI-test host app.
  5. Add a debug-only kit gallery screen, reachable in fixture mode, for UI tests.
  6. Run the first full audit, then record in the test file any audit type excluded and why (R26).
  7. Kit code is extension-safe for the widget.
- **Patterns to follow:** `TallylineDesign/Components/*` composition rules; `Motion.swift` tokens.
- **Test scenarios:**
  - The kit gallery UI test runs `performAccessibilityAudit` at the default and XXXL sizes and passes.
  - The gallery screenshot attachment exists for light and dark.
  - The source lint allows `buttonStyle(` only inside `TallylineDesign/Kit/`.
  - The fonts are registered: a UI test asserts a label's font name begins with "AtkinsonHyperlegibleNext".
  - The existing agreement test fails when a font file is listed in `project.yml` but not in `xtool.yml`.
- **Verification:** `ios.yml` passes the build, extension embedding and UI test steps. The widget still builds.

### U7. Follow read model and GitHub reads

- **Goal:** The API serves one project read model plus cached, permission-aware CI and version reads.
- **Requirements:** R2, R3, R4, R5, R31. Settled owners: KTD6, KTD8, KTD13, KTD16.
- **Dependencies:** U4. The data unit merges before the kits so both Follow screens can start right after U15.
- **Files:**
  - Create: `apps/api/src/routes/follow.ts`, `apps/api/src/services/follow.ts`, `apps/api/src/services/github-reads.ts`, `docs/follow.md`, a migration for `plan_imports` (KTD16).
  - Modify: `apps/api/src/db/schema.ts`, `packages/types/src/follow.ts` (from U2), `apps/api/src/app.ts` or the route index, `apps/api/src/routes/github.ts` (manifest `checks: read`), `apps/api/src/openapi.ts`, `apps/api/src/services/plan-import.ts` (write `plan_imports` on apply), `apps/api/src/services/portfolio.ts` and `routes/portfolio.ts` (`liveRuns` and `waitingRuns` per project), `apps/api/src/routes/ios-contract.test.ts`, `apps/ios/Sources/TallylineCore/TrackerClient.swift`, `apps/ios/Sources/TallylineCore/TrackerModels.swift`.
  - Create, iOS fixtures: `apps/ios/Tests/TallylineCoreTests/Fixtures/follow*.json`.
  - Test: `apps/api/src/routes/follow.test.ts`, `apps/api/src/services/github-reads.test.ts`, `apps/api/src/services/follow.test.ts`, `apps/ios/Tests/TallylineCoreTests/FollowModelTests.swift`.
- **Approach:**
  1. Core read: plans grouped by source path with units in plan order and KTD13 states. Runs are grouped pinned, live or recent, linked to their unit when the issue carries a plan ref. PRs are deduplicated by URL with repo, number, state and linked unit. Milestones carry progress, and the current phase is the first incomplete milestone by target date.
  2. Use a constant query count and the workspace filter on every query. Each handler calls `getWorkspaceProject` first. Access is members-only (KTD6).
  3. `github-reads.ts` takes an injected fetch and clock. Tests use recorded JSON fixtures only (R31).
  4. CI and version endpoints return `{state, asOf, items}` with the KTD8 states.
  5. Generate the iOS contract fixtures through the existing `IOS_FIXTURES=write` path.
- **Patterns to follow:** `services/portfolio.ts` (constant queries, visibility), `routes/portfolio.ts` tests, `services/roadmap-summary.ts`.
- **Test scenarios:**
  - Happy path: a project with one imported plan (3 units), one active session on U2's issue and one merged PR returns U1 queued, U2 running with that run, and the PR linked to U2.
  - Covers AE4. A session on an issue with no plan ref appears under `runsOutsidePlan`.
  - Covers AE3. A unit present in an earlier import and absent from the latest reports `removedFromPlan`.
  - A plan unit whose issue was moved to another project still reports the issue's state and marks `movedTo`.
  - A canceled issue maps to `dropped`, and duplicate maps to `dropped`.
  - Covers AE1. An `awaitingInput` session is in `pinned` with the elicitation text when present, and `null` text otherwise.
  - A pending session older than 15 minutes is flagged `stuck`. A complete session older than 24 hours is excluded from `recent`.
  - Visibility: for each of the three endpoints, a project id from another workspace gets 404. An agent key gets 403.
  - Applying a plan import writes one `plan_imports` row with the sha and unit-id list. A dry run writes none.
  - A plan whose only import predates `plan_imports` returns units with ref-only status and `latestImport: null`.
  - Security: a session PR URL of `javascript:alert(1)` and one on a non-GitHub host are dropped. A PR on a repo not bound to the project triggers no GitHub fetch.
  - Tenancy: two workspaces binding the same repo full name with different installations never share a cache entry.
  - A 403 naming a missing permission yields `unavailable`. A 403 with `x-ratelimit-remaining: 0` yields the rate-limited path.
  - The portfolio read returns `liveRuns` and `waitingRuns` per project without adding queries per project.
  - Versions group by tag prefix, with `v*` first.
  - Query count stays constant when going from 1 to 20 plans (assert the query counter).
  - Covers AE2. A GitHub 403 that names the `checks` permission returns `state: "unavailable", reason: "permission"`, and a second PR on the same repo in the same request makes no second fetch.
  - GitHub 429 with a cached value returns the cached value with its `asOf`. Without a cached value it returns `state: "error"`.
  - A pending check is cached for 60 s and refetched after the injected clock advances 61 s.
  - Versions: a repo with no releases falls back to tags. With no tags it returns an empty list, not an error.
  - Covers AE6. A project with no bound repo returns `repos: []`, and the CI and versions endpoints return `state: "no-repo"`.
  - iOS `FollowModelTests` decodes every follow fixture.
- **Verification:** The API tests pass with no network access. `docs/follow.md` documents the endpoints and the permission note. The iOS contract fixtures are regenerated and decode.

### U8. Web IA, shell and Follow screen

- **Goal:** The web app's navigation centres on following agents, and each project lands on its Follow screen.
- **Requirements:** R1, R2, R3, R4, R5, R13 (touched files), R15, R18, R20, R25. Settled owners: KTD7, KTD10, KTD17.
- **Dependencies:** U15 (and through it U5 and U7).
- **Files:**
  - Modify: `apps/web/lib/sidebar-nav.ts`, `apps/web/lib/goto-map.ts`, `apps/web/components/app/shell.tsx`, `apps/web/components/app/project-switcher.tsx`, `apps/web/components/global-nav.tsx`, `apps/web/app/(app)/projects/[id]/page.tsx`, `apps/web/app/(app)/overview/page.tsx`, `apps/web/components/portfolio-overview.tsx`.
  - Create: `apps/web/app/(app)/projects/[id]/loading.tsx`, `error.tsx`; `apps/web/components/follow/{follow-screen,plans-panel,runs-panel,prs-panel,ci-cell,phase-panel,versions-panel,run-detail,unit-detail,pr-detail,project-summary,stream-status}.tsx`; `apps/web/app/api/projects/[id]/follow/route.ts`, `ci/route.ts`, `versions/route.ts`; `apps/web/lib/follow.ts`.
  - Move: the current project updates, errors and milestones content becomes the Phase panel plus a secondary view linked from it.
  - Test: `apps/web/lib/follow.test.ts`, `apps/web/lib/sidebar-nav.test.ts`, `tools/e2e/tests/follow.spec.ts`, `tools/e2e/scripts/seed-demo.mjs` (seed a plan import, sessions in each state and PR links).
- **Approach:**
  1. Sidebar sections: Following (projects with live and waiting badges from the portfolio counts), Work (My issues, Inbox, Notifications, Issues, Board, Triage, Review, Activity), Planning (Roadmap, Cycles, Insights), then Support and Settings at the foot. The project page has the sub-nav DESIGN.md defines: Follow (default), Issues, Board, Roadmap, and Settings (owners and admins only). The old updates, errors and milestones content moves into the Phase panel, which links to the full updates and errors view.
  2. Decorative nav icons are removed (R19). Status dots stay because they carry meaning.
  3. The Follow screen follows KTD17. The master column has a sticky toolbar and the pinned, runs, plans and PRs panels. Phase and versions sit in the header strip, which wraps to two lines at 390 px.
  4. Below 768 px the detail opens as a pushed route via `?sel=`, and back restores selection.
  5. Keyboard: j/k within the focused panel, Tab between panels, Enter opens detail, Esc returns focus to the row. Selection is kept by id across refetches.
  6. The client refetches per KTD7 with a 500 ms debounce. The BFF routes use `lib/proxy.ts` (`no-store`, server-built upstream path).
- **Patterns to follow:** `components/portfolio-overview.tsx` keyboard rows, `components/roadmap-pulse.tsx` refetch, the `sidebar-nav` parity test.
- **Test scenarios:**
  - `sidebar-nav` builds the Following section with badges from fixture counts, and the `g` hints keep parity with `global-nav`.
  - `lib/follow.ts` groups runs into pinned, live and recent, and keeps the selected id stable when the order changes.
  - Covers AE1. The e2e test injects an `awaitingInput` session event and sees the pinned row within 2 s, plus the sidebar badge.
  - Covers AE2. The e2e test routes `follow/ci` to a permission payload and sees "CI unavailable — permission" on each PR, with the runs panel unaffected.
  - Covers AE6. The e2e test on a seeded project without a repo sees one "Bind a repo" CTA and no CI or versions panels.
  - Keyboard e2e: j/k moves selection, Enter opens detail, Esc returns focus to the same row.
  - Mobile e2e at 390 px: tapping a run pushes `?sel=run:<id>`, and back returns to the list with the row selected.
  - With nothing selected on desktop, the detail pane shows the pinned run, or a project summary when no runs exist. It is never blank.
  - Dropping the stream shows the stale indicator. A failed refetch keeps rows visible and shows the stale banner with retry.
  - axe passes on the Follow screen in both themes. A newly pinned run is announced through the live region.
  - The BFF follow responses carry `cache-control: no-store`.
  - Each panel shows its skeleton while its route is delayed, and its error state with retry on a 500. Retry refetches only that panel.
  - The state matrix (R25): each Follow panel forced to loading via `page.route` shows a skeleton (not a centred spinner), forced to an empty payload shows its empty state, and forced to error shows a reason and retry.
- **Verification:** The Follow e2e passes at both viewports. `lint:design` counts for touched files are zero. The U2 Follow mock and the real screen match in structure in the PR screenshots.

### U9. Web work surfaces onto the kit

- **Goal:** Every work surface uses the kit and meets the state, density and keyboard rules.
- **Requirements:** R13, R15, R16, R17, R18, R19, R20.
- **Dependencies:** U11.
- **Files:**
  - Modify: `apps/web/app/(app)/{issues,issues/[key],board,triage,review,roadmap,cycle,insights,activity,notifications,my-issues,support,welcome}/**` and their components (`board-client`, `issue-detail-client`, `roadmap-client`, `issue-list-client`, `review-queue`, `activity-feed`, `session-timeline`, `insights` charts).
  - Create: the missing `loading.tsx`/`error.tsx` per the U3 audit.
  - Test: existing `tools/e2e/tests/{board,detail,lists,roadmap,triage-review,keymap}.spec.ts` updated; `apps/web/lint-design-allowlist.json` counts lowered.
- **Approach:**
  1. Use a scripted codemod for mechanical button, input and state swaps, then make the behaviour edits by hand.
  2. Insights charts get token series colours, custom tooltips, stripped gridlines and direct labels.
  3. Cards inside cards become hairline sections.
  4. The issue detail session timeline links to the Follow run detail.
- **Test scenarios:**
  - The existing e2e specs pass unchanged in behaviour.
  - The U3 audit script reports zero raw controls and full state coverage for these routes.
  - The insights chart renders direct labels, and no default Recharts palette colour appears in the DOM.
  - Every list surface supports j/k and Enter (keymap spec extended).
- **Verification:** The allowlist has zero entries for these routes, and the audit JSON shows zero for them.

### U10. Web settings, account, auth, legal and landing onto the kit

- **Goal:** The remaining web surfaces use the kit, which finishes the web migration.
- **Requirements:** R13, R15, R16, R18.
- **Dependencies:** U9.
- **Files:**
  - Modify: `apps/web/app/(app)/settings/**` (22 pages), `apps/web/components/settings/**`, `apps/web/components/account/**`, `apps/web/app/(auth)/**`, `apps/web/app/(legal)/**`, `apps/web/app/page.tsx`, `apps/web/components/landing/**`.
  - Test: `tools/e2e/tests/settings-*.spec.ts`, `landing.spec.ts`, `smoke.spec.ts`.
- **Approach:** Forms use kit fields. Settings keeps its existing nav and layout, and only its controls, states and tokens change in this unit. A settings master-detail redesign would be a behaviour change, kept out of this mechanical unit. The landing keeps its hero but moves controls and colours onto tokens. The `ui.tsx` re-export shims are deleted once nothing imports them.
- **Test scenarios:**
  - The settings specs pass with unchanged behaviour.
  - The auth pages pass the axe spec in both themes.
  - The U3 audit reports zero raw controls across `apps/web`.
- **Verification:** `apps/web/lint-design-allowlist.json` is empty, and the audit JSON totals are zero for web.

### U11. iOS IA and Follow screen

- **Goal:** The iOS app's navigation centres on following agents, with a native Follow screen per project.
- **Requirements:** R1, R2, R3, R4, R5, R14 (touched files), R15. Settled owners: KTD6, KTD11.
- **Dependencies:** U8.
- **Files:**
  - Create: `apps/ios/Sources/tallyline_ios/Follow/{FollowView,FollowPlansSection,FollowRunsSection,FollowPRsSection,FollowRunDetail,FollowUnitDetail,FollowPRDetail}.swift`, `apps/ios/Sources/TallylineCore/FollowFeed.swift` (grouping logic, Linux-testable).
  - Modify: `apps/ios/Sources/tallyline_ios/App/FixtureMode.swift` (add the follow fixtures), `Shell/ShellView.swift` (tabs per R2; Home and Now merge into Following as the project list with live and waiting counts; Roadmap opens from the project header; Settings stays on the profile button), `Projects/ProjectDetailView.swift` (lands on Follow), `AppRouter.swift`, `HomeOverview.swift`.
  - Test: `apps/ios/Tests/TallylineCoreTests/FollowFeedTests.swift`, `apps/ios/UITests/FollowTests.swift`.
- **Approach:**
  1. The layout is a list with sections: pinned, live runs, plans (expandable units), PRs with CI, and phase and versions in the header.
  2. The detail is pushed, on iPhone and iPad alike.
  3. Offline: render the last cached snapshot with an "as of" label. CI and versions show an offline state, and nothing is editable (AE5).
  4. A push opens the Following tab (push deep links are deferred).
  5. Fixture mode, from U6, serves `Fixtures/follow*.json`.
  6. Rows keep a 44 pt minimum hit region (R20).
- **Patterns to follow:** `HomeOverview` (logic in Core with tests), `NowFeed`, `WorkspaceModel` caching.
- **Test scenarios:**
  - `FollowFeedTests`: grouping into pinned, live and recent, plan unit ordering, and runs outside a plan.
  - Covers AE5. Given a cached snapshot and an offline client, the feed returns the snapshot with `asOf` and an offline CI state.
  - `FollowTests` (fixture mode) opens a project, sees the pinned waiting run, and opens the run detail. `performAccessibilityAudit` passes at the default and XXXL sizes, and screenshots are attached.
  - Empty fixture shows `TLEmptyState`. An error fixture shows `TLErrorState` with retry.
- **Verification:** `ios.yml` passes, including the new UI tests.

### U12. iOS screens onto the kit

- **Goal:** Every iOS screen uses the kit, which finishes the iOS migration.
- **Requirements:** R14, R15, R16, R18, R20.
- **Dependencies:** U10.
- **Files:**
  - Modify: every view under `apps/ios/Sources/tallyline_ios/**` per the U3 audit: issue list, detail, property sheet, compose, review queue, search, roadmap, now, the 8 settings screens, sign-in and push views.
  - Test: `apps/ios/UITests/ScreensAuditTests.swift`, `SourceLintTests.swift`.
- **Approach:**
  1. Replace `.borderedProminent`, `.bordered` and `.plain` with kit styles.
  2. Replace `ContentUnavailableView`/`ProgressView` with the kit states.
  3. Replace spacing literals with tokens.
  4. Lists use monospaced digits for counts and times.
- **Test scenarios:**
  - `ScreensAuditTests` opens each primary screen in fixture mode and passes the accessibility audit, with screenshots attached.
  - The source lint reports zero system button styles outside the kit, and zero `ProgressView()` outside `TLSkeleton`.
- **Verification:** The audit JSON totals are zero for iOS, and `ios.yml` passes.

### U15. Lint rules and gates in ratchet mode

- **Goal:** Every new rule and gate exists, with baselines, before migration starts. Then U8–U12 see their own violations.
- **Requirements:** R22, R23, R24, R26, R27 (R25 is exercised by U8's state matrix and runs in this gate). Settled owners: KTD9, KTD12.
- **Dependencies:** U6.
- **Files:**
  - Create: `packages/silver-lining/eslint/rules/{no-nested-card,no-overlay-shadow,no-gradient-glass,no-banned-font,numeric-tabular,async-states,focus-visible,motion-budget,kit-controls-only}.mjs`, `tools/e2e/tests/design-gate.spec.ts`, `tools/e2e/lib/layout-probes.ts`, `tools/e2e/lib/screens.ts` (screen list shared with `shoot.mjs`), `apps/ios/UITests/DesignGateTests.swift`.
  - Modify: `packages/silver-lining/eslint/index.mjs`, `packages/silver-lining/scripts/lint-design.ts` (CSS rules: banned fonts, transition durations and easings, `outline: none` without a replacement, `box-shadow` outside overlays, gradients and `backdrop-filter`), `packages/silver-lining/scripts/ratchet.ts` (baselines for the new rules), `apps/web/lint-design-allowlist.json` (new baselines), `apps/web/eslint.config.mjs`, `tools/e2e/scripts/shoot.mjs`, `package.json` (`test:design-gate`), `.github/workflows/check.yml`, `apps/ios/Tests/TallylineCoreTests/SourceLintTests.swift` (with per-file baselines for system button styles and spacing literals).
  - Test: `packages/silver-lining/test/lint-rules.test.ts`.
- **Approach:**
  1. Each rule has valid and invalid fixtures.
  2. `async-states` requires that a component which calls a data hook or fetch in `apps/web/components` renders the kit `EmptyState` itself, always. Loading and error may come from the component (`Skeleton`, `ErrorState`) or from the route's `loading.tsx` and `error.tsx`. A missing empty state fails even when the route supplies the other two.
  3. `numeric-tabular` requires the kit `Table`, or `tabular-nums`, on elements that render counts and times through the known formatters (`RelativeTime`, number formatters).
  4. The design gate iterates the shared screen list at both viewports and both themes, and runs the layout probes. The probes cover overflow, clipping, fonts, `data-sl-control`, row height and axe. Screens not yet migrated are listed as baselined exceptions that may only shrink.
  5. Add `pnpm test:design-gate` to the root scripts and the e2e CI job.
  6. `DesignGateTests` runs the iOS audit types from R26 on the primary screens migrated so far, with the same shrink-only exception list.
- **Test scenarios:**
  - Each lint rule fails on its invalid fixture and passes on its valid one. For example, `no-nested-card` fails a bordered, rounded `Section` inside another and passes a hairline `divide-y` list. `no-banned-font` fails `font-family: Inter`. `motion-budget` fails `duration-300` and `ease-in-out` and passes 150 ms with the token easing.
  - The design gate fails on a fixture page with a 1600 px-wide element at 1440, and fails on truncated text without a title.
  - The design gate fails when the font check runs with fonts blocked via `page.route`.
  - The state matrix (R25) is owned by U8, which creates the Follow panels; this unit's gate runs it once it exists.
  - `async-states` fails a fixture component that fetches and has route `loading.tsx` and `error.tsx` but no `EmptyState`.
  - `DesignGateTests` runs the audit on every primary screen and fails if any audit issue is raised.
  - `SourceLintTests` fails on a raw `Color(red:` and on a new system `buttonStyle` outside the kit, beyond the file's baseline.
  - Adding a violation to a baselined file fails the ratchet. Removing one passes and lowers the baseline.
- **Verification:** All rules and gates run in CI and pass on main with baselines. Each rule's invalid fixture fails it.

### U13. Enforcement at zero tolerance

- **Goal:** CI fails on any regression from the v1 contract, on both platforms, with no exceptions.
- **Requirements:** R22, R23, R24, R25, R26, R27. Settled owner: KTD12.
- **Dependencies:** U12.
- **Files:**
  - Delete: `apps/web/lint-design-allowlist.json`, the ratchet allowlist path in `packages/silver-lining/scripts/ratchet.ts`, the design-gate and `DesignGateTests` exception lists, the `SourceLintTests` baselines, the `(design)` mock route group and `apps/web/lib/design-fixtures.ts` (the PNGs in `docs/design/v1/mocks/` stay as the historical record).
  - Modify: `.github/workflows/ios.yml` (run all UITests), `.github/workflows/check.yml`.
  - Test: `packages/silver-lining/test/lint-rules.test.ts`, `tools/e2e/tests/design-gate.spec.ts`.
- **Approach:** Flip every U15 rule and gate to zero tolerance. Fix any violation still present, rather than re-adding an exception.
- **Test scenarios:**
  - The ratchet script no longer accepts an allowlist file. Its test asserts that any violation fails.
  - The design gate covers every screen in the shared list, with no exceptions.
- **Verification:** All gates run in CI and pass on main at zero tolerance. A deliberately broken fixture branch, checked locally, fails each gate.

### U14. Versioned design release

- **Goal:** Design v1.0.0 ships as a versioned release on web and iOS.
- **Requirements:** R28, R29. Settled owner: KTD14.
- **Dependencies:** U13.
- **Files:**
  - Modify: `DESIGN.md` (`version: 1.0.0`), `CHANGELOG.md` (a Design v1.0.0 entry under Unreleased), `ROADMAP.md` (a dated update line), `docs/releasing.md` (document the `design-v*` tag).
  - Create: `docs/design/CHANGELOG.md` (the design changelog from alpha to 1.0.0, listing contract changes, tokens, kit, IA and gates).
  - Test: `packages/silver-lining/test/design-md.test.ts` (asserts a semver `version` that matches the latest design changelog heading).
- **Approach:**
  1. After the PR merges, create the GitHub release `design-v1.0.0` on the merge commit, with notes from the design changelog.
  2. Push the next `ios-v` minor tag. That is `ios-v1.3.0` if `ios-v1.2.1` is still the latest; re-check the tags at release time. `ios-release.yml` then runs as normal and stops at TestFlight, behind the owner's `testflight` approval.
  3. No App Store submission.
- **Test scenarios:**
  - `design-md.test.ts` fails when the DESIGN.md version and the changelog heading disagree.
- **Verification:**
  - The `design-v1.0.0` release exists.
  - The next `ios-v` minor tag is pushed, and its `ios-release.yml` run is queued or waiting on approval. A runner outage defers only the TestFlight upload. The design release stands.
  - `publish.yml` did not run for the design tag.

---

## Verification Contract

| Gate | Command / location | Applies to |
|---|---|---|
| Typecheck, lint and unit tests | `pnpm check` | every unit |
| Design lint (ratchet, then zero in U13) | `pnpm lint:design` | every unit |
| Contrast floors | `pnpm test:contrast` | U1, U4, any token change |
| Token drift | `pnpm test:token-parity` | U1, U4, U14 |
| API tests (fixtures, no network) | `pnpm --filter @tallyline/api test` | U7 |
| Web e2e on the seeded real-API stack | `pnpm --filter @tallyline/e2e test` | U2, U5, U8–U10, U13, U15 |
| Design gate (overflow, clipping, fonts, kit controls, row height, axe, state matrix) | `pnpm test:design-gate` | U15, then every UI PR |
| iOS core tests | `TALLYLINE_CORE_ONLY=1 swift test` in `apps/ios` | U1, U4, U6, U7, U11–U13 |
| iOS app build and UI tests | `.github/workflows/ios.yml` `app-macos` job | U6, U11–U13, U15 |
| Audit counts | `tools/design-audit` JSON | U3, U9, U10, U12 |
| Rendered screenshots, desktop and mobile, both themes | `tools/e2e/scripts/shoot.mjs`, `shoot-mocks.mjs`; PR body links | every UI PR |
| Code review | `ce-code-review` on each PR | every unit |

Every UI PR body carries the frontend-craft nine-item checklist, ticked honestly.

---

## Definition of Done

- **Global:**
  - All 15 units are merged to main in the stated merge order, and CI is green on main.
  - DESIGN.md is at `1.0.0`, with a design changelog.
  - The `design-v1.0.0` release exists, and the next `ios-v` minor tag is pushed, with its `ios-release.yml` run queued.
  - No raw controls remain outside the kits. The lint allowlist is deleted.
  - Every gate in the Verification Contract runs in CI.
  - No experimental or abandoned code remains in any diff. Mock-only markup from U2 is replaced by kit components in U5, and U13 deletes the mock route.
- **Per unit:** the unit's Verification is met, its test scenarios exist and pass, its PR passed code review with no blocking findings, and its rendered screenshots are attached when it touches UI.
