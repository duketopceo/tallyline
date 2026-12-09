---
title: Repo roadmap sync - Plan
type: feat
date: 2026-12-08
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# Repo roadmap sync - Plan

## Goal Capsule

- **Objective:** Luke opens Tallyline (web, MCP, or CLI) and sees, for every repo he tracks, which planned units, requirements, and roadmap items are done and which are not, without running a manual import.
- **Means:** A server-side sync in `apps/api` that mirrors each enabled repo's `docs/plans/*.md` and `ROADMAP.md` into Tallyline on push, with done state derived from the repo (KTD7, KTD8).
- **Authority:** This plan's Product Contract, then its KTDs, then existing repo conventions in `AGENTS.md` and `docs/import.md`.
- **Stop conditions:** Stop if the sync would need write access to any repo (one-way, KTD1). Stop if any path lets one workspace read another workspace's repo data. No deploy and no merge without owner approval.
- **Execution profile:** Multi-unit ce-work run on branch `feat/repo-roadmap-sync`, one PR.
- **Tail ownership:** Owner runs the bulk onboarding (U9) with a human token after merge and deploy.

---

## Product Contract

### Summary

Connected repos mirror their Compound Engineering plans and roadmap into Tallyline automatically. Each repo maps to one project, each plan file to one milestone, each unit, requirement, and roadmap item to one issue. Done state comes from the plan text and from merged PRs that name a unit. Agents get MCP and CLI tools to enable repos, check sync status, and ask what is done.

### Problem Frame

Luke runs about 150 active repos. Fifty carry ce-plan plans and twenty-nine more carry only a `ROADMAP.md`. Tallyline can import a plan today, but only by a manual CLI or MCP call per file, and the import never reads done state from the repo. So the tracker goes stale the day after an import, and "what is left in repo X" still means opening the repo and reading plans by hand.

### Key Decisions

- **One-way sync: the repo is the source of truth.** Tallyline mirrors and never writes to the repo. (session-settled: user-approved — chosen over two-way write-back: avoids agent and human edits overwriting each other.) Governs R11, R12.
- **Done comes from plan content plus merged PRs that name a unit.** (session-settled: user-approved — chosen over plan content only: most real plans carry no checkboxes or status, so PR evidence carries most of the signal.) Governs R9, R10.
- **One project per repo, one milestone per plan file.** (session-settled: user-approved — chosen over one project per plan: avoids hundreds of projects.) Governs R4.
- **Bartlett-Roofs repos stay out of the personal workspace.** (session-settled: user-approved — chosen over mixing company repos into tallyline.app.) Governs R2.
- **Repos with neither plans nor a roadmap are skipped; roadmap-only repos get roadmap items only.** (session-settled: user-approved — chosen over tracking all 153 repos.) Governs R2, R7.
- **Progress shows in the existing portfolio and follow views, not a new dashboard.** (session-settled: user-approved — chosen over building the unbuilt floorplan dashboard first.) Governs R14.

### Requirements

**Enabling and scope**

- R1. A workspace owner or admin enables sync per connected repo, and the setting persists across disconnect and reconnect.
- R2. Sync runs only for repos that are connected and sync-enabled, and only for repo owners on the workspace's allowed-owner list (seeded with `duketopceo`); bulk onboarding proposes only allowed-owner repos that contain `docs/plans/*.md` or `ROADMAP.md`.

**Mirroring**

- R3. A push to the default branch that changes a plan file or `ROADMAP.md` updates Tallyline within five minutes.
- R4. Each enabled repo maps to one project and each plan file to one milestone named after the plan title.
- R5. Each implementation unit in a plan becomes one issue, in all unit forms in use: `### U1.` headings, `- **U1 Title**` bullets, and `| U1 | ... |` table rows.
- R6. Each requirement (`R1.` style) in a plan becomes one issue labelled `requirement` in that plan's milestone.
- R7. Each `ROADMAP.md` item becomes one issue in a milestone named `Roadmap`.
- R8. A missed webhook never leaves a repo stale for more than one reconcile interval.

**Done state**

- R9. An item is done when the plan marks it done: a checked box on its line, or plan frontmatter `status: landed`; a `superseded` plan cancels its open items. Requirement and roadmap items close only this way, never from PR evidence.
- R10. A unit is done when a PR merged into the default branch names it unambiguously, and the issue records that PR as evidence.
- R11. Sync re-derives state on every run, so state moves back to not done when the repo evidence goes away.
- R12. Tallyline refuses edits to the state, title, description, and milestone of repo-owned issues, on every write path, with an error that names the source file; comments, labels, and assignees stay editable.

**Agent and human access**

- R13. Agents and the CLI can list tracked repos, read per-repo sync status, enable a repo, link it to a project, and request a resync.
- R14. Per-repo status reports sync state, last synced commit, parse warnings, and per-item state with its evidence; the portfolio view shows per-plan done counts.

**Safety**

- R15. Webhooks stay signature-verified, all reads and writes stay scoped to the repo's workspace, and tokens never appear in logs, errors, or stored warnings.
- R16. Sync reads only plan and roadmap paths at a pinned commit, with per-file and per-repo size caps.

### Acceptance Examples

- AE1. **Covers R10, R11.** Given plan `docs/plans/x-plan.md` has unit U3 and PR #40 titled `feat: thing (U3)` merged and its changed files include `docs/plans/x-plan.md` and no other plan with a U3 (KTD3 condition 3), when sync runs, then the U3 issue is done with PR #40 as evidence; when a PR whose body says `This reverts commit <PR #40 merge sha>` merges, the next sync moves U3 back to not done.
- AE2. **Covers R10.** Given two plans in the repo both have a U3 and a merged PR names only `U3` without touching either plan file or citing a plan path, when sync runs, then neither U3 changes state and the repo status lists an `ambiguous_unit_ref` warning.
- AE3. **Covers R12.** Given issue `[KP-U3]` is repo-owned, when an agent calls `update_issue` to set it done, then the API refuses with `REPO_OWNED` and names `docs/plans/x-plan.md`.
- AE4. **Covers R8.** Given the push webhook for commit `abc` was lost, when the reconcile sweep runs, then it sees the default-branch head differs from the last synced commit and syncs `abc`.

### Scope Boundaries

- Two-way sync and any repo write: out (KTD1 decision).
- The floorplan dashboard (`docs/plans/2026-11-14-0300-feat-all-repo-floorplan-dashboard-plan.md`): out.
- Installing the GitHub App and binding an installation stay human-only browser steps.

### Deferred to Follow-Up Work

- `disconnect_repo` and `backfill` MCP tools.
- Streaming sync events into `list_events`.
- A separate Bartlett workspace with its own installation.
- Parsing plan "Luke actions" lists into issues.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Repo-owned issues are marked by their `plan` external ref and a `repo_sync` source.** The sync owns state, title, milestone, and description of those issues; every other field stays user-owned. The `REPO_OWNED` guard lives in the shared issue service write path (state transitions, title, description, milestone, and manual `import_plan`), not in one route, and exempts only the `system:repo-sync` actor. Implements the one-way Key Decision; governs R11, R12.
- KTD2. **Done evidence resolves in a fixed order.** Plan frontmatter `superseded` cancels; frontmatter `landed` or a checked box marks done; then a matching merged PR marks done; otherwise backlog. Implements the done-signal Key Decision; governs R9, R10.
- KTD3. **PR-to-unit matching needs a disambiguator.** A PR matches unit `U<N>` of plan P only when one holds: the PR names `<SCOPE>-U<N>` for P's scope; the PR body cites P's repo path; or the PR's changed files include P and no other plan with a `U<N>`. When a bare `U<N>` fits more than one plan and none of those holds, prefer the single candidate plan whose status is not `landed` or `superseded`; if that still leaves more than one, emit an `ambiguous_unit_ref` warning and change nothing.
  - **Reverts negate evidence.** A merged PR whose body contains `This reverts commit <sha>`, where the sha is the merge sha of an evidence PR, removes that PR as evidence for its units. Evidence is evaluated in merge order.
  - **Evidence persists per unit.** Each matched PR is stored on the unit's `github_pr` ref with PR number and merge sha. Later syncs fetch only PRs merged after the last synced merge time and re-evaluate stored evidence only for reverts.
  - **First-sync window.** The first sync reads merged PRs back to the earliest commit date of the repo's non-landed plans, capped at 1,000 PRs; a cap hit records a warning.
  - **Changed files are fetched only when needed.** Only PRs carrying a bare, otherwise ambiguous unit ref trigger a changed-files call.
  Governs R10.
- KTD4. **Plan scope is assigned once and stored.** The first sync reuses a scope declared in plan frontmatter (`scope:`) or used by a prior manual import of that path; only when neither exists does it derive one from the filename slug. It de-duplicates the key within the repo, stores it on the plan source row, reports it in status so authors can cite it, and reuses it on later syncs. This prevents duplicate issues when titles change, because `planRefId` keys on `repo:path:unitId`, not the scope. Governs R5.
- KTD5. **One milestone per plan file via a source column.** `project_milestones` gains nullable `source_repo` and `source_path`; sync finds its milestone by source, not by title, and renames it when the plan title changes. Plan phases stop creating milestones for synced plans; the phase becomes a label on each unit issue. Governs R4.
- KTD6. **Sync reuses the import core in-process and treats every matched issue as managed.** It overwrites title and description regardless of the stored content hash. A new internal entry point in `services/plan-import.ts` takes parsed plans plus derived evidence, applies directly in one transaction under the existing per-plan advisory locks, and skips the dry-run hash gate. It accepts unit, requirement, and roadmap items. It runs as a new `system:repo-sync` actor that callers can never assert. It writes a `plan_imports` row only when the content hash changes. Governs R5, R11.
- KTD7. **Trigger is push-marks-dirty plus a reconcile sweep.** The push and pull_request webhook handlers only record `pending_sha` on the repo row and return. A single-flight `setInterval` sweep, modelled on the GlitchTip pull sync in `apps/api/src/index.ts`, ticks every 60 seconds to process repos with a `pending_sha`. Every 15 minutes it also compares each enabled repo's default-branch head with `last_synced_sha`. A repo is processed only when both `enabled` and `sync_enabled` are true; disconnect leaves `sync_enabled` untouched so reconnect restores sync. Governs R1, R3, R8.
- KTD8. **Content comes from the Git trees and blobs API at a pinned sha.** `services/github-reads.ts` gains tree and blob readers using the installation token. The sync lists the tree once, filters to `docs/plans/*.md`, `plans/*.md`, and root `ROADMAP.md`, and fetches only blobs whose sha changed since the last sync. Caps: 1 MB per file, 300 plan files per repo, 4 MB total, 500 items per file, 5,000 items per repo; a cap hit records a warning and skips the file. A plan path that disappears while a new path has the same blob sha in the same sync is a rename: the source row and external refs move to the new path instead of cancel-and-recreate. Governs R16.
- KTD9. **The parser grows inside `packages/types`.** `parsePlan` adds bullet and table unit forms, frontmatter `status`, unit-line checkboxes, and `R<N>.` requirements; a new `parseRoadmap` reads checkbox lists and status-column tables. Unknown shapes produce `problems`, never throws. Parsers stay pure so the MIT CLI can use them for dry runs. Governs R5, R6, R7, R9.
- KTD10. **State may move backward for repo-owned issues only.** The `STATE_RANK` forward-only guard in `plan-import.ts` stays for manual imports and is bypassed for the sync actor. Governs R11.
- KTD11. **Enabling sync is owner/admin only.** `POST /github/repos/sync` sets `sync_enabled` and needs a human admin credential or an admin PAT; agent keys may call it with `mode: dry_run` only. Enabling also requires the repo owner to be on the workspace allowed-owner list. Resync needs write scope, coalesces, enforces a 60-second minimum per repo, and returns the in-flight or last run. Governs R1, R2, R13.
- KTD12. **A deleted plan file cancels its open items and archives its milestone.** Done items stay done. The plan source row keeps a `removed_at` timestamp so status can report it. Governs R4, R11.
- KTD13. **MCP and CLI tools are thin API wrappers.** They follow `defineTool` in `apps/mcp-server/src/tools.ts` and the `commands` registry in `tools/cli/src/commands.ts`. Read tools set `readOnly`. `get_repo_status` takes `detail: summary|items` so 50 repos do not flood agent context. Governs R13, R14.
- KTD14. **Item identity for requirements and roadmap items.** Requirements key as `repo:path:R<N>`. Roadmap items key as `repo:ROADMAP.md:<section>/<normalized title>`, with a stored ordinal as the fallback when a title changes in place. Governs R6, R7.

### High-Level Technical Design

Sync flow from push to mirrored state:

```mermaid
sequenceDiagram
  participant GH as GitHub
  participant WH as webhooks route
  participant DB as Postgres
  participant SW as repo sync sweep
  participant RD as github-reads
  participant PI as plan-import core
  GH->>WH: push or pull_request (signed)
  WH->>WH: verify HMAC, dedupe delivery
  WH->>DB: set pending_sha on enabled repo
  WH-->>GH: 202
  SW->>DB: claim dirty or stale repos (single-flight)
  SW->>RD: tree at sha, changed blobs, merged PRs
  RD-->>SW: plan and roadmap text, PR list
  SW->>SW: parse, derive evidence (KTD2, KTD3)
  SW->>PI: apply as system:repo-sync (KTD6)
  PI->>DB: issues, milestones, refs, plan source rows
  SW->>DB: last_synced_sha, status, warnings
```

Repo sync status lifecycle reported by `get_repo_status`:

```mermaid
stateDiagram-v2
  [*] --> disabled
  disabled --> never_synced: admin enables
  never_synced --> syncing: sweep claims
  syncing --> ok: applied
  syncing --> no_sources: no plans or roadmap
  syncing --> failed: fetch or apply error
  syncing --> rate_limited: GitHub 403/429
  ok --> syncing: new pending_sha or stale head
  no_sources --> syncing: new pending_sha
  failed --> syncing: next sweep with backoff
  rate_limited --> syncing: after reset time
  ok --> disabled: admin disables
```

### Assumptions

- Luke's PR titles keep naming units the way current repos do, for example `feat(ios): Following tab (U11) (#338)`.
- The GitHub App's existing `contents: read` permission and `push` subscription are enough; no new app permissions are needed.
- The production API runs one instance, so an in-process single-flight sweep is sufficient. Postgres advisory locks still guard against a second instance.

### Sources

- Plan import core and dedupe: `apps/api/src/services/plan-import.ts`, `apps/api/src/routes/import.ts`, `docs/import.md`.
- Parser: `packages/types/src/plan.ts`.
- GitHub: `apps/api/src/lib/github.ts` (HMAC), `apps/api/src/routes/webhooks.ts`, `apps/api/src/services/github-automation.ts`, `apps/api/src/services/github-sync.ts` (installation tokens), `apps/api/src/services/github-reads.ts` (cached reads), `apps/api/test/github-replay.ts`.
- Views: `apps/api/src/services/portfolio.ts`, `apps/api/src/services/follow.ts`.
- Sweep pattern: GlitchTip pull sync in `apps/api/src/index.ts` and `apps/api/src/services/glitchtip-sync.ts`.

---

## Implementation Units

### U1. Plan and roadmap parser extensions

- **Goal:** Parse every unit, requirement, status, and checkbox form in use, plus `ROADMAP.md`.
- **Requirements:** R5, R6, R7, R9 (KTD9).
- **Dependencies:** none.
- **Files:** `packages/types/src/plan.ts`, `packages/types/src/roadmap.ts`, `packages/types/src/index.ts`, `packages/types/src/plan.test.ts`, `packages/types/src/roadmap.test.ts`, `packages/types/src/__fixtures__/` (copies of real plans from this repo and luke-the-duke-show).
- **Approach:**
  1. Extend `ParsedPlan` with `status`, `requirements[{id,text,checked,line}]`, and per-unit `checked` and `form`.
  2. Add unit matchers for bold-bullet and table-row forms beside `UNIT_HEADING`.
  3. Add `parseRoadmap` returning items with title, section, and done flag from checkboxes or a status column.
- **Patterns to follow:** existing `parsePlan` and its `problems` array.
- **Test scenarios:**
  - Heading-form plan yields the same units as today (characterization).
  - Bullet-form plan (`docs/plans/2026-11-09-1400-feat-portfolio-overview-plan.md` fixture) yields its units with titles.
  - Table-form plan (floorplan fixture) yields U1-U5.
  - `- R1.` and `- **R1 ...**` requirements both parse; IDs stay stable.
  - Frontmatter `status: landed` and `superseded` parse; a missing status is undefined.
  - `- [x] U2 ...` marks U2 checked.
  - Duplicate `U3` heading produces a `duplicate_unit` problem, not a throw.
  - Roadmap with checkbox list and a `| Item | Status |` table yields items with done flags.
  - Empty file and binary-looking input return no items and one problem.
- **Verification:** Parser tests pass on all fixtures; existing import tests still pass unchanged.

### U2. Schema for sync state and plan sources

- **Goal:** Persist per-repo sync state, per-plan source rows, and milestone sources.
- **Requirements:** R1, R4, R8, R14 (KTD4, KTD5, KTD12).
- **Dependencies:** none.
- **Files:** `apps/api/src/db/schema.ts`, `apps/api/drizzle/0049_repo_roadmap_sync.sql` (check the duplicate `0043_` numbering first), `apps/api/drizzle/meta/`.
- **Approach:**
  1. `github_repos` gains `sync_enabled`, `pending_sha`, `last_synced_sha`, `sync_status`, `sync_error_code`, `synced_at`, `sync_attempts`, `next_sync_at`.
  2. New `repo_plan_sources`: workspace, repo id, path, kind (`plan`|`roadmap`), scope, blob sha, title, status, milestone id, warnings jsonb, `removed_at`; unique on `(workspace_id, repo_id, path)` and `(workspace_id, repo_id, scope)`.
  3. `project_milestones` gains nullable `source_repo_id` and `source_path` with a partial unique index.
  4. Workspaces gain `repo_sync_allowed_owners` (text array, default `{duketopceo}` for the existing personal workspace via migration, empty for others).
- **Patterns to follow:** `0048_plan_imports.sql`, workspace-scoped foreign keys in `schema.ts`.
- **Test scenarios:**
  - Migration applies on the test template DB and is idempotent on re-run.
  - Unique constraint rejects a second source row for the same repo and path.
  - Deleting a workspace cascades its plan source rows.
- **Verification:** `pnpm --filter api test` migrates cleanly; drizzle snapshot matches schema.

### U3. GitHub tree, blob, and merged-PR readers

- **Goal:** Read plan and roadmap content and merged PRs for one repo at a pinned sha.
- **Requirements:** R3, R10, R15, R16 (KTD8).
- **Dependencies:** none.
- **Files:** `apps/api/src/services/github-reads.ts`, `apps/api/src/services/github-reads.test.ts`, `apps/api/test/fixtures/github/` (replay fixtures).
- **Approach:**
  1. Add `getDefaultBranchHead`, `getPlanTree(sha)`, `getBlob(sha)`, and `listMergedPrsSince(date)` with title, body, merge sha, and changed file names.
  2. Reuse `classify` for rate-limit and permission errors and `REPO_RE` validation.
  3. Enforce KTD8 caps before decoding blobs.
- **Patterns to follow:** existing readers in `github-reads.ts`, `replay()` from `apps/api/test/github-replay.ts`.
- **Test scenarios:**
  - Tree filter keeps `docs/plans/a.md`, `plans/b.md`, `ROADMAP.md` and drops `docs/plans/sub/c.md` and `src/ROADMAP.md`.
  - Blob over 1 MB returns a `file_too_large` warning, not content.
  - 403 with rate-limit headers classifies as `rate_limited` with reset time.
  - 404 on a repo classifies as `not_found` without leaking the token.
  - Merged-PR listing pages until the since-date and excludes unmerged PRs.
- **Verification:** Reader tests pass from replay fixtures with no network.

### U5. PR-to-unit matcher

- **Goal:** Resolve merged PRs to plan units with evidence, per KTD3.
- **Requirements:** R10 (KTD3).
- **Dependencies:** U1.
- **Files:** `apps/api/src/services/unit-refs.ts`, `apps/api/src/services/unit-refs.test.ts`.
- **Approach:** Pure function from (PR title, body, changed files, plan scopes and unit IDs) to matches, negations, and warnings. No network or DB.
- **Execution note:** Before finalizing the tie-breaker, sample merged PR titles from three target repos and record how many bare-unit PRs resolve under KTD3.
- **Patterns to follow:** key matcher in `apps/api/src/services/pr-links.ts`.
- **Test scenarios:**
  - `feat: x (KP-U3)` matches plan with scope KP.
  - Bare `(U3)` with one plan in the repo matches it.
  - Covers AE2. Bare `U3` with two candidate plans and no disambiguator yields `ambiguous_unit_ref`.
  - Bare `U3` with changed files including only plan P matches P.
  - Body citing `docs/plans/p-plan.md` plus `U3` matches P.
  - `U30` does not match `U3`; `TLY-42` is ignored.
  - Unit ID absent from every plan yields `unknown_unit_ref`.
  - Bare `U3` with two candidate plans, one `landed`, resolves to the other plan.
  - A revert PR citing an evidence PR's merge sha removes that evidence; a later re-land restores it.
- **Verification:** Matcher tests pass.

### U4. Sync engine

- **Goal:** Turn one repo at one sha into mirrored issues, milestones, and state.
- **Requirements:** R4, R5, R6, R7, R9, R11, R14 (KTD1, KTD2, KTD4, KTD5, KTD6, KTD10, KTD12, KTD14).
- **Dependencies:** U1, U2, U3, U5.
- **Files:** `apps/api/src/services/repo-sync.ts`, `apps/api/src/services/plan-import.ts`, `apps/api/src/lib/actor.ts`, `apps/api/src/routes/repo-sync.test.ts`.
- **Approach:**
  1. Ensure the repo's bound project; create it from the repo name when unbound.
  2. Diff tree blobs against `repo_plan_sources`; parse only changed files.
  3. Build evidence per KTD2 using U5's matcher.
  4. Call the new internal import entry point per plan under the `system:repo-sync` actor.
  5. Mark removed files per KTD12, then write sync status and warnings.
- **Execution note:** Start with a failing integration test for AE1 against real Postgres.
- **Patterns to follow:** `importPlan` transaction and advisory locks; `routes/import-plan.test.ts` seeding helpers.
- **Test scenarios:**
  - Covers AE1. First sync of a fixture repo creates one project, one milestone per plan, and one issue per unit and requirement.
  - Second sync at the same sha writes nothing and no new `plan_imports` row.
  - Plan title change renames its milestone and keeps issue identities.
  - Checkbox unchecked in a later commit moves the issue back to backlog.
  - `superseded` plan cancels open items and leaves done items done.
  - Deleted plan file cancels open items, archives the milestone, sets `removed_at`.
  - Roadmap-only repo gets a `Roadmap` milestone and no unit issues.
  - A hand-edited description on a repo-owned issue is overwritten; a label added by a user is kept.
  - Sync for repo in workspace A never reads or writes rows in workspace B.
  - Callers cannot assert the `system:repo-sync` actor through any route.
  - Renaming a plan file keeps issue identities and moves refs to the new path.
  - A requirement is not closed by a merged PR naming `R2`; it closes when its line is checked.
  - A file over 500 items is skipped with a warning.
- **Verification:** Engine tests pass; manual import tests unchanged.

### U6. Triggers, sweep, guard, and write endpoints

- **Goal:** Keep repos in sync without manual calls and protect repo-owned fields.
- **Requirements:** R1, R3, R8, R12, R13, R15 (KTD1, KTD7, KTD11).
- **Dependencies:** U2, U4.
- **Files:** `apps/api/src/services/github-automation.ts`, `apps/api/src/index.ts`, `apps/api/src/routes/github.ts`, `apps/api/src/services/issues.ts`, `apps/api/src/services/plan-import.ts`, `apps/api/src/openapi-extra.ts`, `apps/api/test/permission-matrix.csv`, `apps/api/test/matrix-ops.ts`, `apps/api/src/routes/repo-sync-triggers.test.ts`.
- **Approach:**
  1. Push and pull_request handlers set `pending_sha` for enabled repos on the default branch only.
  2. Add the sweep with single-flight flag, backoff via `next_sync_at`, and the 15-minute stale-head check; skip under tests.
  3. Add `POST /github/repos/sync` (enable/disable, KTD11) and `POST /github/repos/resync`.
  4. Add the `REPO_OWNED` guard in the shared issue service per KTD1.
  5. Register routes in OpenAPI and the permission matrix.
- **Patterns to follow:** GlitchTip sweep in `index.ts`; `repo-project.test.ts` for admin-only routes.
- **Test scenarios:**
  - Signed push to default branch on an enabled repo sets `pending_sha`; push to another branch does nothing.
  - Unsigned or bad-signature push returns 401 and changes nothing.
  - Covers AE4. Sweep tick with head ahead of `last_synced_sha` and no pending sha syncs the repo.
  - Two resync calls in flight return the same run.
  - Member (non-admin) enabling sync gets 403; admin PAT succeeds; agent key with `apply` gets 403 and with `dry_run` gets the preview.
  - Covers AE3. `update_issue` state change on a repo-owned issue returns `REPO_OWNED` with the source path; a label change succeeds.
  - The guard also refuses title, description, and milestone edits through every write entry point, including bulk update and manual `import_plan`.
  - Enabling sync for a `Bartlett-Roofs` repo returns 403 when that owner is not allowed.
  - A resync inside 60 seconds of the last run returns the last run without fetching.
  - A disconnected repo with `sync_enabled` true is skipped by the sweep and resumes after reconnect.
  - Failed sync increments attempts and sets `next_sync_at` with backoff; error stored has no token text.
- **Verification:** Trigger and guard tests pass; permission matrix test passes with new routes.

### U7. Read API and portfolio plans

- **Goal:** Expose per-repo sync status and per-plan progress.
- **Requirements:** R14 (KTD13).
- **Dependencies:** U2, U4.
- **Files:** `apps/api/src/routes/github.ts`, `apps/api/src/services/repo-sync-status.ts`, `apps/api/src/services/portfolio.ts`, `apps/api/src/openapi-extra.ts`, `apps/api/test/permission-matrix.csv`, `apps/api/src/routes/repo-sync-status.test.ts`, `apps/api/src/routes/portfolio.test.ts`.
- **Approach:**
  1. `GET /github/repos` adds sync fields.
  2. New `GET /github/repos/:repoId/status?detail=summary|items` returns status, last synced sha, `stale`, warnings, plans with done/total, and items with evidence when requested.
  3. Portfolio adds `plans[]` per project with constant query count.
- **Patterns to follow:** `followCore` in `services/follow.ts`; portfolio constant-query tests.
- **Test scenarios:**
  - Status distinguishes never synced, syncing, ok, no sources, failed, and rate limited.
  - `detail=items` returns unit evidence source and PR number; `summary` omits items.
  - Read-scope agent key can read status; another workspace's repo id returns 404.
  - Portfolio query count stays constant with 1 and 20 synced plans.
- **Verification:** Read API and portfolio tests pass.

### U8. MCP tools and CLI commands

- **Goal:** Give agents and the CLI the same repo sync actions.
- **Requirements:** R13, R14 (KTD13).
- **Dependencies:** U6, U7.
- **Files:** `apps/mcp-server/src/tools.ts`, `apps/mcp-server/src/tools.test.ts`, `tools/cli/src/repos.ts`, `tools/cli/src/commands.ts`, `tools/cli/src/client.ts`, `tools/cli/src/cli.ts`, `tools/cli/src/parity.test.ts`, `tools/cli/src/__snapshots__/`, `SKILL.md`, `docs/agents.md`, `docs/mcp.md`.
- **Approach:** Add `list_repos`, `get_repo_status`, `enable_repo_sync`, `link_repo_project`, `resync_repo` and CLI `tallyline repos list|status|enable|link|resync` with `--json` and `--dry-run`.
- **Patterns to follow:** `import_plan` tool and `import-plan` CLI command.
- **Test scenarios:**
  - Each tool calls the expected endpoint with workspace scoping.
  - Read tools carry `readOnly`.
  - `enable_repo_sync` defaults to dry run.
  - CLI and MCP parity test lists the new names.
  - Help snapshot updated.
- **Verification:** MCP and CLI tests pass; SKILL.md lists the tools.

### U9. Bulk onboarding command and docs

- **Goal:** Let the owner enable the plan-bearing and roadmap-bearing repos (about 79) in one reviewed step.
- **Requirements:** R2, R13.
- **Dependencies:** U8.
- **Files:** `tools/cli/src/repos.ts`, `tools/cli/src/repos.test.ts`, `docs/repo-sync.md`, `docs/github-sync.md`.
- **Approach:** `tallyline repos onboard --owner duketopceo` lists installation repos visible to the workspace, keeps those with plans or a roadmap, prints the dry-run plan, and applies only with `--apply` and an admin credential.
- **Test scenarios:**
  - Repos owned by `Bartlett-Roofs` never appear in the proposal.
  - Repos with neither plans nor roadmap are listed as skipped.
  - Apply without an admin credential fails before any write.
- **Verification:** CLI tests pass; `docs/repo-sync.md` documents enabling, status, and the one-way rule.

---

## Verification Contract

| Gate | Command | Applies to |
|---|---|---|
| Types | `pnpm typecheck` | all units |
| Lint | `pnpm lint` | all units |
| Parser tests | `pnpm --filter @tallyline/types test` | U1 |
| API tests | `pnpm --filter api test` with a disposable `DATABASE_URL` (never the dev DB) | U2-U7 |
| MCP and CLI tests | `pnpm --filter mcp-server test`, `pnpm --filter cli test` | U8, U9 |
| Full check | `pnpm check` | before PR |

Use the workspace package names from each `package.json` if they differ from the filters above.

---

## Definition of Done

- All requirements R1-R16 are covered by a passing test or a named verification step.
- AE1-AE4 each have a passing test.
- No route lets one workspace read or write another workspace's sync data.
- No token text appears in stored warnings, errors, or logs in tests.
- `SKILL.md`, `docs/agents.md`, `docs/mcp.md`, and `docs/repo-sync.md` describe the new tools and the one-way rule.
- Abandoned or experimental code from dead-end attempts is removed from the diff.
- Per unit: its Verification line holds.

---

## Risks

| Risk | Mitigation |
|---|---|
| Ambiguous bare `U<N>` PR names mark the wrong unit | KTD3 refuses to guess and warns |
| Sweep load on 50 repos hits GitHub rate limits | Tree-then-changed-blobs reads, `rate_limited` status with reset-based backoff |
| Repo-owned guard surprises users editing synced issues | Error names the source file; non-owned fields stay editable |
| Second API instance double-processes repos | Per-plan advisory locks and atomic claim on `next_sync_at` |
| Parser misreads a novel plan shape | Unknown shapes become warnings in status, never silent drops |
