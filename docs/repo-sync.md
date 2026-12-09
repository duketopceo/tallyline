# Repo roadmap sync

Tallyline mirrors a connected repo's plans and roadmap into the board, so you see
which planned units, requirements and roadmap items are done without running a
manual import. The repo is the source of truth; Tallyline never writes to it.

## What syncs

For each sync-enabled repo, on push (plus a reconcile sweep):

- `docs/plans/*.md` and `plans/*.md`: units (`U<N>`), requirements (`R<N>`) and
  frontmatter status. One milestone per plan file.
- `ROADMAP.md` at the repo root: checkbox lists and status tables.
- Merged pull requests that name a unit, used as done evidence.

A repo with neither plans nor a roadmap ends as `no_sources` and creates nothing.
A roadmap-only repo gets roadmap items only. Each repo maps to one project (link
it with `link`).

Done state resolves in this order: frontmatter `superseded` cancels; frontmatter
`landed` or a checked box marks done; then a matching merged PR marks done;
otherwise backlog.

## Allowed owners

Only repos whose GitHub owner is on the workspace allowed-owner list can be
enabled. The list is empty by default and no migration seeds it, so a workspace
never gains an owner because of an installation binding. The deployment owner
seeds it for the designated workspace with one statement:

```sql
UPDATE workspaces SET repo_sync_allowed_owners = '{duketopceo}'::text[] WHERE slug = '<workspace-slug>';
```

Anything else is refused with `OWNER_NOT_ALLOWED` (403). Company repos under `Bartlett-Roofs` stay out of the
personal workspace and are never onboarded.

## Enabling

Enabling is dry run by default. Applying needs an owner or admin human
credential; agent keys can only preview and get `FORBIDDEN_ROLE` on apply.

```
tallyline repos list
tallyline repos enable duketopceo/kate            # dry run
tallyline repos enable duketopceo/kate --apply    # writes; owner/admin human
tallyline repos enable duketopceo/kate --apply --disable
tallyline repos link duketopceo/kate --project "Kate"
```

MCP: `list_repos`, `enable_repo_sync` (`mode` defaults to `dry_run`),
`link_repo_project`.

### Bulk onboarding

```
tallyline repos onboard --owner duketopceo            # dry run, prints the table
tallyline repos onboard --owner duketopceo --apply    # enables each candidate
```

The table shows repo, allowed, already enabled and action. Candidates are the
connected repos of that owner whose owner is allowed and that are not yet
enabled. Not-connected, disallowed and already-enabled repos are listed with the
reason. The API cannot say whether a repo has plans or a roadmap before sync
runs, so onboarding does not filter on it: a repo with neither finishes as
`no_sources`. `--apply` stops at the first `FORBIDDEN_ROLE`; repos enabled
before it stay enabled (the error says how many, or that nothing was enabled);
other per-repo failures are reported and the rest continue.

## Status and resync

```
tallyline repos status duketopceo/kate           # summary
tallyline repos status duketopceo/kate --items   # per-item state and evidence
tallyline repos resync duketopceo/kate
```

Status reports sync state (`disabled`, `never_synced`, `syncing`, `ok`,
`no_sources`, `failed`, `rate_limited`), the last synced commit, parse warnings,
and per plan the done/total of units and requirements. `--items` adds each item
with its issue key, state and evidence (`plan_status`, `checkbox`, `merged_pr`
with PR number, or `none`). MCP: `get_repo_status` with `detail`.

Resync queues a sync on the next sweep tick (about a minute). Requests within 60
seconds of the last one, or while a run is in flight, coalesce and return the
current run. `SYNC_DISABLED` (409) means sync is off.

## One-way rule

Synced issues are repo-owned. State, title, description and milestone edits are
refused on every write path with `REPO_OWNED` (409), naming the source file. Edit
the repo file instead and let the sync pick it up. Comments, labels and
assignees stay editable.

## Warnings

Parse problems and PR-matching problems appear in status as warnings, never as
sync failures. Common ones: `ambiguous_unit_ref` (a PR named a unit that fits
several plans; nothing changes) and `unknown_unit_ref` (no plan defines that
unit). Warnings never contain tokens.

## Referencing units in PRs

A merged PR marks a unit done when it names the unit with a disambiguator:

- `<scope>-U<N>`, for example `feat: add sweep (KP-U3)`.
- `<scope> U<N>`, for example `KP U3`.
- A bare `U<N>` when the repo has one plan, when the PR body cites the plan path,
  or when the PR's changed files include only that plan.

`U30` does not match `U3`, and issue keys like `TLY-42` are ignored. A revert PR
(`This reverts commit <sha>`) removes the reverted PR's evidence. The scope of
each plan is shown in status so you can cite it.
