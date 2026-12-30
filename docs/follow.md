# Follow API

Three read endpoints feed the per-project Follow screen on web and iOS. Types and Zod schemas live in `packages/types/src/follow.ts`; the iOS models are in `apps/ios/Sources/TallylineCore/TrackerModels.swift`.

All three are members only. A cookie session or a personal access token of a workspace member works. An agent key gets `403 FORBIDDEN_AGENT`, because the view spans every agent's runs. A project id from another workspace is `404`. The endpoints accept no repo, sha or URL parameters.

| Endpoint | Source | Fails on its own |
|---|---|---|
| `GET /v1/workspaces/:ws/projects/:id/follow` | Tallyline's database only | no GitHub dependency |
| `GET /v1/workspaces/:ws/projects/:id/follow/ci` | GitHub, cached | yes |
| `GET /v1/workspaces/:ws/projects/:id/follow/versions` | GitHub, cached | yes |

A GitHub failure cannot blank plans, runs or pull requests: those come from the core read.

## Core read

`followCore` returns plans, runs, pull requests, milestones and bound repos in a fixed number of queries (the project lookup plus six), whatever the number of plans or runs. Every query carries the workspace filter, and the project is resolved with `getWorkspaceProject` first.

- **Plans** are grouped by repo and source path, units in plan order. `latestImport` is the newest `plan_imports` row for that path (`sha`, `importedAt`), or `null` for a plan imported before the record existed. Such plans show ref-only unit status.
- **Unit state** comes from the matched issue: backlog and todo are `queued`, in_progress `running`, in_review `in_review`, done `done`, canceled and duplicate `dropped`, triage `triage`. Two extra states: `not_imported` (the latest import lists the unit, no issue carries its plan ref) and `removed_from_plan` (an issue carries a plan ref whose unit is absent from the latest import). An issue moved to another project keeps reporting its state, with `movedTo` set to the project name.
- **Runs** are agent sessions on the project's issues, ordered pinned, live, recent. `pinned` is `awaitingInput`, with `question` taken from the newest elicitation activity (`null` when there is none). `live` is pending, active or stopping; a pending run older than 15 minutes has `stuck: true`. `recent` is complete, error or stale within 24 hours. Live runs stay listed however old they are. `runsOutsidePlan` lists the ids of runs whose issue carries no plan ref.
- **Pull requests** come from `github_pr` links on the project's issues and the PRs its sessions named, deduplicated by repo and number. Only `https://github.com/{owner}/{repo}/pull/{n}` is accepted; other hosts and schemes (including `javascript:`) are dropped, and the emitted URL is rebuilt from the parsed parts. `state` is `unknown` when only a session named the PR. `planPath` is the plan that owns the linked unit, or `null`; clients must match both `planPath` and `unitId`, because unit ids repeat across plans.
- **Milestones** carry done and total issue counts (canceled and duplicate excluded). `currentMilestoneId` is the first incomplete milestone by target date.
- **Repos** are `github_repos` rows with this `projectId`, `enabled = true` and a non-null `installationId`.

## CI and versions

Both return `{ state, asOf, items, message }`. `state` is `ok`, `no-repo` (no bound repo; the Follow screen shows "Bind a repo") or `error`.

CI items are per pull request of a bound repo, with `state` one of `passing`, `failing`, `pending`, `no-checks`, `unavailable` or `error`. Pull requests on a repo that is not bound to the project are not read and are left out of `items`.

- Reads use the GitHub App installation token. The cache key always includes the workspace and the installation id, so two tenants never share an entry even for the same repo name.
- The cache is in process memory, so each API replica has its own.
- Pending CI is cached for 60 seconds. Terminal CI and the version list are cached for 10 minutes.
- A 403 that names a missing permission yields `unavailable` with `reason: "permission"`. The result is cached for 10 minutes per installation and repo, so the next pull request of that repo makes no fetch.
- A 429, or a 403 carrying rate-limit headers, serves the last cached value with `asOf` set to when it was cached. With no cached value the item is `error`. A rate-limited answer is remembered per installation (for the `retry-after` period, one minute by default, 15 minutes at most), so later requests serve the cache or an error without calling GitHub until it passes. `asOf` on the endpoint is the oldest cached time among the stale items.
- Versions fall back to tags when a repo has no releases, and return an empty list when it has neither. They are sorted with the `v` series first, then the other tag prefixes (`ios-v`, `design-v`, ...) by name. Release notes are plain text, control characters removed, 1000 characters at most. Links are rebuilt from the repo and tag.

### GitHub App permission

CI needs the `checks: read` permission. New installs created from the manifest at `GET /v1/workspaces/:ws/github/manifest` request it. An installation created before this change must accept the new permission in GitHub (Settings, GitHub Apps, the app's installation, review the permission request). Until then the PRs panel shows "CI unavailable, permission" and nothing else is affected.

## Portfolio

`GET /v1/workspaces/:ws/portfolio` now returns `liveRuns` (pending, active or stopping sessions) and `waitingRuns` (`awaitingInput` sessions) per project, in the same fixed set of queries. The web sidebar badges and the workspace overview read them.

## Plan import record

Applying a plan import (`POST /import/plan` with `mode: "apply"`) writes one `plan_imports` row: workspace, project, repo, path, sha, title, the unit list in plan order and the import time. A dry run writes none. "Latest import" is the newest row per (project, repo, path).

## Tests

- `apps/api/src/services/github-reads.test.ts`, `follow.test.ts` and `routes/follow.test.ts` use recorded JSON from `apps/api/test/fixtures/github/` and an injected fetch, token source and clock. They make no network calls.
- `apps/api/src/routes/ios-contract.test.ts` writes `apps/ios/Tests/TallylineCoreTests/Fixtures/follow_*.json` with `IOS_FIXTURES=write`; `FollowModelTests` decodes them.
