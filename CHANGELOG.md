# Changelog

All notable changes to Tallyline (formerly docketry). Format loosely follows
[Keep a Changelog](https://keepachangelog.com); versions follow semver.

## [2.0.1] - 2026-12-29

### Fixed

- `npx @duketopceo/tallyline-cli` now resolves the CLI by exposing a matching
  `tallyline-cli` bin entry.
- The pinned installer locates the scoped npm tarball name
  (`duketopceo-tallyline-cli-<version>.tgz`).

## [Unreleased]

### Added

- **Design v1.0.0: Tallyline redesigned for following agents, unified and test-enforced**: each project lands on one Follow screen (plans and units, live runs, PRs with CI, roadmap phase, versions) on web and iOS, and every web surface and iOS screen is on one token source and one control kit per platform (`@tallyline/silver-lining/react`, `TallylineDesign/Kit`). Design lint, a rendered design gate (47 web screens, desktop and mobile, both themes) and iOS accessibility audits run at zero tolerance in CI. DESIGN.md is at 1.0.0; see `docs/design/CHANGELOG.md`. Released as `design-v1.0.0`.
- **Grouped sidebar and project switcher**: the web sidebar is now Workspace (Overview, My issues, Inbox), Work, Projects, Planning (Roadmap, Cycles) and Settings, with a project switcher under the workspace name that opens a project or the overview. It collapses to a rail (`[`) on desktop and is a drawer on phones; `g` sequences and Cmd+K are unchanged, and every hint now comes from one shared map. Page headers and the sidebar use the named type scale.
- **New public landing page**: logged-out `/` leads with the tally mark as one restrained three.js scene, loaded after first paint, skipped under reduced motion and replaced by the static mark when WebGL is unavailable. The copy is server-rendered and indexable. The old animated board loop is gone. See DESIGN.md (Imagery) for the exception and its limits.
- **Portfolio overview**: a landing page at `/overview` (`g o`) showing every project with ticket counts by state, progress, milestone progress, recent activity and cached GlitchTip error health, from one aggregated `GET /v1/workspaces/:ws/portfolio` read. It is now the page after sign-in, and `/projects` redirects to it. See `docs/portfolio.md`.
- **GlitchTip error feed per project**: connect GlitchTip once per workspace (token sealed at rest), map a project to a GlitchTip project, and the project page shows its open errors, recent errors and links, from a cache refreshed every 5 minutes with Retry-After backoff and fail-soft status. New API under `/v1/workspaces/:ws/glitchtip/connection` and `/projects/:id/glitchtip`, MCP tools `list_project_errors` and `get_project_error`, and ticket-from-error. See `docs/glitchtip.md`.
- **Agent plugins and ticket hooks for every coding agent**: `plugins/tallyline` now ships manifests for Claude Code, Codex, Devin, Cursor and Factory, plus `gemini-extension.json` and `.agents/plugins/marketplace.json` at the repo root. All of them wrap the one `@duketopceo/tallyline-mcp-server` entry in `.mcp.json`. Claude Code also gets session hooks: at session start the ticket named by `TALLYLINE_ISSUE` or the branch (for example `kp-12-widget`) is claimed, and on stop a commit and PR link is posted and the ticket moves to `in_review`. The hooks never block the agent, and do nothing without a ticket id or a token. See `plugins/tallyline/README.md`.
- **Relations, blocked badges, session PR links and suggestion chips on the web** (U19, U23, U25): the issue page gains a Relations section (Blocks, Blocked by, Related to, Duplicate of; add and remove) and a row of suggestion chips with Accept and Dismiss behind a Suggest button. Board cards and list rows show Blocked while an unfinished issue blocks them. Each agent run in the session timeline lists the PRs the agent reported. The API adds `blocked` to issue list rows, names the other issue and the direction on each relation, and adds the agent session to `GET /issues/:key/sessions`. Plan import now writes each in-plan "Depends on" as a blocks edge; re-runs add only missing edges and skip any that would close a cycle.
- **The last three agent actions** (S3-U4b): "Polish with AI" rewords a project's facts-only status draft and is refused if it drops a done or blocked issue. "Draft PR brief" on the issue page (and the `draft_pr_brief` MCP tool) writes a Summary, Changes and Testing description ending in `Closes KEY`. An agent waiting on a question now shows it on the issue page with a reply box, Send, and "Draft answer". All three run on the workspace's AI provider and limit, and none posts anything by itself.
- **Agent questions reach a person** (U23): when an agent asks for input, the issue's assignee (or creator, or staff) gets a notification, at most one a minute per issue. An unanswered question goes stale after `SESSION_INPUT_TIMEOUT_MS` (default 24h).
- **Duplicate suggestions by title** (U25): generating suggestions now proposes up to three issues with similar titles (pg_trgm), with no model needed. The "first workspace label" fallback is gone.
- **iOS: generated Silver Lining theme and iPad layout** (S5-U7): `pnpm --filter @tallyline/silver-lining generate` now also writes `apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift`, and `test:token-parity` fails if it is stale. `Theme.swift` reads every colour from that table and follows light, dark and Increase Contrast (high-contrast dark). Settings gains an appearance picker. On iPad and wide windows the app uses a sidebar split view; a hardware keyboard gets Command-1 to 4 for sections, Command-N new issue, Command-R refresh and Command-Return to post a comment. The glint is now the DESIGN.md four-point glyph.
- **iOS accessibility pass** (S6-U6): VoiceOver reads each issue as one clear sentence, with rotors for urgent issues and agent work. Text follows Dynamic Type, state names read naturally, and CI runs Xcode's accessibility audit.
- **Share to Tallyline on iOS** (S6-U4): share a link or text from any app to file it in triage. It works offline and sends from the app's outbox later without duplicates. Images wait for attachment support.
- **iOS Shortcuts** (S6-U5): Create issue, Open issues and Open issue by key in the Shortcuts app and Spotlight. Create issue works offline and uses the team you last picked.
- **iOS widgets** (S6-U3): My issues, Needs your review and Cycle progress on the Home Screen and Lock Screen. Widgets read a snapshot the app saves on the phone and never call the network. Lock Screen sizes show counts only.
- **iOS push notifications** (S6-U2, see `docs/push.md`): Settings > Notifications turns push on, picks which kinds to get and sets quiet hours. The phone registers with the relay itself; your server only stores a sealed handle. Tapping a push opens Issues or Review. Signing out removes the handle.
- **iOS works offline** (S6-U1): issue lists read from a cache on the phone and sync by delta. New issues, edits and comments queue in an outbox when the network is gone and send on reconnect, in order per issue, each with its own idempotency key. Rejected or exhausted writes wait in Settings > Outbox with the reason, for Retry or Discard. See `apps/ios/README.md`.
- **Connect OpenRouter without copying a key, and Settings > AI** (S3-U3, S3-U7; see `docs/llm-assist.md`): admins click Connect OpenRouter, approve on OpenRouter and land back on `/settings/ai/openrouter`; the server trades the one-time code for a key through PKCE and seals it. The verifier only exists inside a sealed state bound to the person and workspace, valid for 10 minutes (`/ai/openrouter/start`, `/ai/openrouter/complete`). Settings > AI shows the provider, this month's spend and limit, and adds a compatible-endpoint form, Test and Disconnect. The CLI gains `tallyline ai status | test | disconnect | connect openrouter | connect compatible`; OpenRouter runs headless (print the URL, paste the code) and a compatible key is read from a hidden prompt or stdin, never from arguments. The `/welcome` AI step now links to Settings > AI.
- **Connect a coding agent in one step** (S3-U6): `tallyline agent connect <claude|codex|cursor|opencode>` adds only a `tallyline` entry for the OAuth `/mcp` endpoint to the agent's own config, backs the file up first, and `tallyline agent undo` restores the old entry. Codex's TOML is edited line by line so comments survive; JSONC files are refused. No key is written; the agent signs in through the browser with read and write. The web shows the same steps at `/settings/agents/connect`.
- **Agent actions v1** (S3-U4): summarize, triage suggestions and duplicate checks now run on the workspace's own AI provider (or the server's), so the monthly limit and usage ledger cover them. New break-down action proposes up to 8 sub-issues (`POST /issues/:key/breakdown-suggest`, MCP `suggest_sub_issues`, web "Suggest sub-issues"); nothing is created until a person clicks Create. Provider errors show their plain reason on the page.
- **Content-free push relay and device push tokens** (S4-U3, see `docs/push.md`): a new `apps/push-relay` service forwards Ed25519-signed pings to Apple with a fixed line per kind and a badge, never issue content. Phones register with the relay and hand the server a sealed handle (`/push/config`, `/devices/current/push`). People can turn kinds off and set quiet hours (`/push/preferences`). Off unless `TALLYLINE_PUSH_RELAY_URL` is set (migration `0042_push_relay`).
- **Project status feed on the web and agent inbox mentions** (U14, U20): `/projects/<id>` lists a project's status updates (health, author with an agent marker, safe markdown) and posts a new one, with a draft-from-activity button. The agent `inbox` MCP tool now also returns mentions and answered questions (`GET /agent-inbox`), and a new `ack` tool clears them (migration 0041 adds `agents.inbox_acked_at`).
- **Zero-skill self-host: `tallyline setup`, `stop`, `resume`, `backup`, `update`** (S2-U1, S2-U5; see `docs/deploy.md`): a guided wizard that checks the computer, offers (never silently runs) a Docker install, generates keys into `~/.tallyline/` at mode 0600, starts the published images, waits for `/health` and opens `/bootstrap`. Re-running offers repair or update and never deletes volumes. The keys screen cannot be passed without confirming a copy is kept, and `backup` keeps asking until then. `update` backs up first and rolls back to the previous release on failure. The server-side `start` verb is `resume` because `tallyline start <KEY>` already moves an issue to in progress.
- **Pinned installer** (S2-U2, repo side): `tools/install/install.sh` verifies the release tarball against an embedded SHA-512 and refuses to run until `tools/install/pin.sh` pins it after the npm publish; `publish.yml` gains an `images` job pushing `ghcr.io/duketopceo/tallyline-{api,web}`.
- **Railway one-click deploy config** (S2-U4, repo side): `deploy/railway/` config-as-code and the template variable contract. The published button is an operator step.
- **Native app redirect schemes** (OAuth for `/mcp`): `redirect_uris` may now be an RFC 8252 §7.1 private-use scheme (reverse-domain, for example `app.tallyline.ios:/oauth/callback`). Matched by exact string, PKCE only; schemes without a dot (`javascript:`, `data:`, `file:`) stay rejected. Groundwork for the iOS client.
- **Offline-client groundwork** (see `docs/offline-sync.md`): `GET /issues?updatedSince=` delta reads with stable keyset paging, and `Idempotency-Key` on issue create, issue update and comment create (migration `0038_idempotency_keys`).
- **QR pairing and a device registry for the mobile app** (see `docs/auth.md`): members mint a five-minute single-use pairing code, the phone redeems it for a 90-day device credential, rotates it, and people list and revoke their devices (`/devices/pairing`, `/auth/pair/redeem`, `/devices`; migration `0039_device_pairing`).
- **Bring your own AI provider** (see `docs/llm-assist.md`): admins connect OpenRouter or any OpenAI-compatible endpoint per workspace (`/ai/provider`, `/ai/provider/test`, `/ai/usage`). Keys are sealed at rest and never returned, a monthly spend limit stops calls before they happen, and the endpoint obeys the webhook SSRF policy (migration `0040_ai_providers`).
- **Deploy lock and provenance** (`ops/deploy.sh`, U3): one deployer under `flock`, refuses a dirty tree, a target off `origin/main` or older than the running commit, runs the backup, builds api, web and mcp-server with `--profile mcp` and an `org.opencontainers.image.revision` label, health-checks all three, reads the labels back and logs commit, time and actor. See `docs/deploy.md`.
- **Browser sign-in for the CLI** (S1-U7, client half; see `docs/auth.md`): the web app now serves `/device`, where an admin or owner approves the code their terminal shows, choosing the workspace and read-only or read-write access. `tallyline connect` offers "In your browser" first and falls back to pasting a token; `tallyline connect --browser` works over SSH, `--paste` skips the choice. Signed-out visitors return to `/device` with the code after login.
- **First-run checklist and install status** (S2-U3): `GET /v1/workspaces/{ws}/system/status` (admin only, read-only, never a secret) reports database health, backup age, sign-in methods, AI provider, email, public-address problems and workspace counts. The new `/welcome` page (Settings, Setup) turns it into a checklist with the next action for each step; members get a short getting-started list. A backup that is not set up is an attention state, not an error; a saved AI key that can no longer be read is reported instead of failing. `ops/backup.sh` can touch a marker file (`BACKUP_MARKER_FILE`) so the checklist can show backup age.

### Fixed

- Linking to an issue id from another workspace answers 404, the same as an unknown key (U19).
- **iOS client now decodes the real API**: list routes wrap rows (`{ issues }`, `{ comments }`, `{ teams }` ...), the review queue is flat rows, timestamps carry milliseconds, and pairing returns no user id. The client assumed otherwise and would have failed on first load. A contract test now captures every response the app reads into fixtures, and Swift tests decode them. Issue lists follow `nextCursor`; projects read `status`.
- Oversized AI provider responses are rejected instead of resolving with an empty body.

## [2.0.0] — 2026-10-26

Major release: breaking ops, authorization, and naming changes (all listed
below), a Postgres-only stack, and the agent protocol. The npm packages
`@duketopceo/tallyline-mcp-server` and `@duketopceo/tallyline-cli` jump from 0.1.0 to 2.0.0 so
their versions match the product.

### Added (since 1.0.0, not itemised below)

- **Agent protocol** (#133, #155): typed agent sessions with ack and idle
  sweeps, and the complete Linear-teardown agent protocol (L1–L8) over the
  API and MCP.
- **Automated intake** (#149): fingerprinted ingest into ranked triage;
  duplicates fold into the newest live issue.
- **Plan import** (#140, #143, #150): core import with dry-run diff and
  layered dedupe, `import-plan` CLI, MCP tools, and the skill step.
- **Accounts and identity** (#90, #111): OAuth and org identity (global
  users, memberships, SSO, invites, admin surfaces); mailer, password reset,
  email verification, account deletion, and data export.
- **Usage metering and entitlements** (#108): `402 PLAN_LIMIT`, plus legal
  and trust pages.
- **Agent keys** (#141): revoke, rotate, and default expiry.
- **Projects, milestones, cycles** (#145, #146, #147): repos bound to
  projects with synced-issue backfill, issues linked to milestones, seeded
  `hitl` and `launch-blocker` labels, and weekly cycle auto-scheduling.
- **Webhook-event retention sweep** (#142) and a shared SSE event poller
  (#125).
- **Web**: core UI/UX overhaul (#103, #106, #109, #112), Silver Lining
  tokens and Appearance settings (#101), edge-state contract and typography
  (#135), DOM-rendered landing loop (#152), GitHub repo sync settings
  (#105), CSRF guard on every web write route (#144).

### Changed

- **License is now AGPL-3.0-only** (#114; was MIT).

### GlitchTip integration

#### Added

- **Device authorization (RFC 8628)** for the CLI: `POST /v1/auth/device/code`, `POST /v1/auth/device/token` and the approval routes under `/v1/workspaces/{ws}/device/{userCode}`. Migration `0037_device_authorizations`. API only; the web approval page and the CLI wiring follow.
- **Native GlitchTip webhook** (`POST /webhooks/glitchtip/:token`): GlitchTip's
  own alert payload becomes triage issues through the existing intake pipe,
  routed to a team by GlitchTip project name. Per-workspace secret (stored
  hashed, shown once), admin API at `/v1/workspaces/:ws/glitchtip`, a card in
  Settings > Integrations, and `ops/glitchtip-onboard.py` for one-command
  Pace/Wisp onboarding. See [docs/glitchtip.md](./docs/glitchtip.md). Needs
  migration `0033`.

#### Fixed

- Issue relation and suggestion routes were never mounted and returned 404.
- Workspace export and purge now cover `agent_activities`, `agent_sessions`,
  `intake_events`, `issue_relations`, `issue_suggestions`, `notifications`,
  `usage_daily` and `workflow_definitions`.

### Postgres-only stack

#### Changed (breaking — ops)

- **Redis removed.** Nothing consumed it (health ping only). The dev and
  self-host compose files, the e2e stack, CI service containers, and the
  `ioredis` dependency are gone. `REDIS_URL` is no longer read — remove it
  from your `.env` when convenient; a stale value is ignored, not an error.
- **`GET /health` shape**: `{ status, postgres, uptimeSeconds }` — the
  `redis` field is gone. Update any external healthcheck parsers.
- **Test guard**: `assertSafeTestEnv` now requires only `DATABASE_URL`.

### Go-live security hardening

#### Changed (breaking — authorization fixes from the permission matrix)

- **Agent keys can no longer approve or send back review items** (PLAN-056):
  `POST /issues/:key/review` and `PATCH` state `in_review → done|in_progress`
  return `403 FORBIDDEN_AGENT` for agent credentials. Agents can still move
  work into `in_review`. `tallyline done` with an agent key now stops at
  `in_review`.
- **Webhook endpoints are owner/admin only**: create, update, delete, list and
  delivery log return `403 FORBIDDEN_ROLE` to members and agent keys.
- **`GET /v1/workspaces/:ws/github/setup` is replaced by
  `POST /v1/workspaces/:ws/github/setup`** with body `{"installationId": n}`,
  owner/admin only. GitHub's Setup URL must be a web page that POSTs it.

#### Changed (defaults — review before upgrading an internet-facing install)

- **`AUTH_AUTO_JOIN_SINGLE_WORKSPACE` now defaults to off** (was on). Set `1`
  to keep the old open-membership behaviour.
- **`POST /v1/workspaces` is instance-admin only** unless
  `TALLYLINE_ALLOW_WORKSPACE_CREATE=1` (403 `FORBIDDEN_INSTANCE_ADMIN`).
- **Production refuses weak secrets**: with `NODE_ENV=production` the API
  will not start if `JWT_SECRET` is unset/empty/<32 chars/a known default, or
  if `AUTH_SECRET_KEY` (when set) is weak or equals `JWT_SECRET`.
- **Webhook and agent-dispatch URLs are SSRF-guarded** (private, loopback,
  link-local, CGNAT, ULA, metadata addresses rejected at save and at
  delivery; redirects not followed). Existing endpoints pointing at LAN hosts
  need `TALLYLINE_WEBHOOK_ALLOW_PRIVATE=1`.
- **Rate limiting counts anonymous traffic** per client IP
  (`RATE_LIMIT_ANON_PER_MIN`, default 120; `RATE_LIMIT_AUTH_PER_MIN`, default
  30 for login/bootstrap/invite/OAuth). Behind a proxy set `TRUSTED_PROXY=1`
  so the real client IP is read from `CF-Connecting-IP` / last
  `X-Forwarded-For` hop.

#### Fixed

- **Web app redirects no longer leak the upstream Host**: login/OAuth
  callback, logout, and the middleware login redirect previously built
  absolute `Location` targets from `req.url`. Behind a reverse proxy or
  tunnel that forwards an internal Host (e.g. `localhost:3100`) the browser
  was sent to an unreachable origin after signing in. All auth redirects now
  emit relative `Location` headers, which resolve against the public origin
  the browser actually requested — no config change needed for self-hosters.
- **`/my-issues` ignored the assignee filter** and listed every active
  issue; it now passes `assignee=<current user>` and sorts by priority.
- **Web surface uplift toward the issue-row contract** (DESIGN.md): list
  rows and board cards render priority glyphs, label chips, assignee
  avatars, and relative timestamps; issue detail gains a property rail
  with editable assignee, priority, labels, estimate, due date, cycle,
  and project, plus the rendered description body and a "filed by" agent
  attribution with the provenance glint on agent-created ids.

#### Added

- **Review-queue nav badge**: `GET /v1/workspaces/:ws/review-queue/count`
  returns the number of `in_review` issues carrying at least one dispatch —
  the sidebar Review row shows it as an accent badge, fetched server-side in
  the app layout.
- **Settings admin surfaces for labels, projects, and cycles**: three new
  pages under Settings tabs. Labels can be created (name + swatch),
  renamed/recolored inline, and deleted — backed by new
  `PATCH`/`DELETE /v1/workspaces/:ws/labels/:id` routes (previously the API
  had create/list only; delete detaches via `issue_labels` cascade).
  Projects get create + status transitions + delete; cycles get create
  (team, window, active flag), activate, complete, and delete.
- **Notification inbox** (`/notifications`, `g n`): a `notifications` table
  plus four workspace routes — `GET /notifications` (cursor-paginated,
  joined issue key/title), `GET /notifications/unread-count`,
  `POST /notifications/:id/read`, and `POST /notifications/read-all`.
  Fan-out materializes rows on human assignment, human `@mention` in
  comments (`@name`, `@name-surname`, `@namesurname` forms), `in_review`
  transitions to workspace owner/admin staff (excluding the actor), and
  dispatch failure to the issue's human creator. The surface is
  human-session-only: agent keys get `403 FORBIDDEN_AGENT`, and reading or
  marking another user's notification returns 404. Web: an Inbox sidebar
  entry with an unread-count badge fetched server-side in the app layout,
  a notification list page with mark-read/mark-all actions, and bridge
  routes under `/api/notifications*`.
- **Keyboard property pickers + command-mode verbs** on issue lists:
  `p`/`s`/`l`/`a` open inline pickers (priority digit-jump, legal state
  transitions, label multi-toggle via `labelIds` replace, human/agent
  assignee) applied to the focused row or multi-selection; `:` now accepts
  `priority`, `assign`/`unassign`, `label`, `due`, and `estimate`.
- **Remote MCP endpoint with OAuth 2.1** (PLAN-010/011): `POST /mcp`
  (Streamable HTTP) on the API host, Tallyline as its own authorization
  server (RFC 9728/8414, CIMD + DCR, PKCE S256, resource-bound tokens, rotating
  refresh tokens), a minimal consent page in the web app, and grant
  list/revoke endpoints. See `docs/mcp.md`.

- Security headers on web and API: CSP (nonce + `strict-dynamic` on the web
  app, `default-src 'none'` on the API), `frame-ancestors 'none'`,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy:
  strict-origin-when-cross-origin`, HSTS on https requests; `x-powered-by`
  removed. The web root layout is now dynamically rendered (needed for nonces).
- `ops/backup.sh` / `ops/restore.sh`: encrypted (age) offsite Postgres backups
  to S3-compatible storage, with a documented, tested restore procedure
  (see docs/deploy.md).
- `RateStore` seam in the API rate limiter (in-memory default) for a future
  shared store.
- **Event-driven dispatch recipe** (U4): `docs/adapters.md` now documents
  transition-triggered dispatch over the existing seams — subscribe a webhook
  endpoint to `issue.state_changed`, filter in your consumer, trigger by
  assigning the issue to an agent or `@mention`ing it — including the
  loop-prevention rules. No in-app rule engine.
- **Dispatch acknowledgement timeout** (U3): a dispatch still `queued` after
  `DISPATCH_ACK_TIMEOUT_MS` (default 10 min — beyond the ~7.5 min webhook
  retry budget) is failed loudly on the issue thread and in the activity
  stream instead of hanging forever. `claimed` dispatches are never swept —
  claiming is the acknowledgement. `0` disables the sweep.
- **Board collapses empty columns by default** (U5): per DESIGN, empty board
  columns now render as slim labelled strips (dot + count, click to expand)
  instead of 300px of dead space — a typical board fits 1440px instead of
  overflowing at ~1760px. Columns force-expand during drags so drop zones
  stay full-size; any column can be pinned collapsed/expanded and the choice
  persists per device (`localStorage`).

### Renamed: docketry → Tallyline

The project is now **Tallyline**. In 2.0.0 the docketry compatibility layer
is gone: old env names, headers, token prefixes, cookies and config paths
are rejected. The notes below describe what 2.0.0 accepts and the upgrade
steps.

#### Migration notes

On upgrade from any docketry-named install:

1. Rename every `DOCKETRY_*` environment variable to `TALLYLINE_*`.
   **Old names are ignored, not warned about: a variable left as
   `DOCKETRY_*` behaves as if it were unset.**
2. Re-mint `dok_agt_*` agent keys and `dok_pat_*` PATs; they no longer
   validate. New credentials use `tly_agt_` / `tly_pat_` / `tly_wh_` /
   `tly_inv_`.
3. Expect every web session to sign out once (`dok_*` cookies are not read).
4. With the app stopped and while connected to another database (for
   example `postgres`; Postgres cannot rename the database you are
   connected to), rename it: `ALTER DATABASE docketry RENAME TO tallyline`. Then
   copy or re-point the old `docketry_*` Postgres volume to
   `tallyline-postgres`.

Details:

- **Packages and binaries** — `@docketry/*` → `@tallyline/*`; `docketry` →
  `tallyline`; `docketry-mcp` → `tallyline-mcp`; short alias `dok` → `tly`.
  `dok` remains as a deprecated bin that prints a one-line notice on stderr
  and then runs `tly`. Update agent/MCP configs to the new names.
- **HTTP headers** — outbound webhooks send `X-Tallyline-Signature`,
  `-Event`, `-Delivery`; passthrough MCP uses `x-tallyline-workspace` /
  `x-tallyline-api-url`. `X-Docketry-*` headers are neither sent nor
  accepted.
- **CLI config files** — `.tallyline.json`, `.tallyline/config.json` and
  `~/.config/tallyline/config.json`. `.docketry` paths are not read.
- **n8n / Composio** — node and credential types are now `Tallyline*`,
  Composio tool slugs `TALLYLINE_*`; workflows using the old node types need
  to be re-pointed.
- **Repository and storage** — the GitHub repository is
  `duketopceo/tallyline`, the default Postgres database is `tallyline`, and
  the only compose volume is `tallyline-postgres` (Redis was removed; see
  above). A leftover `docketry_redis` or `tallyline-redis` volume can be
  deleted.

#### Brand

- New mark and lockup in `assets/brand/` (four tally strokes struck by an
  azure line, with a dedicated 16px variant); the old docketry card logo
  is removed.

## [1.0.0] — 2026-10-10

First public release. docketry is a self-hostable, MIT-licensed,
agent-native issue tracker: humans and AI agents work the same board,
through the same system of record.

### Core

- Monorepo toolchain — pnpm workspaces + Turborepo, strict TypeScript
  throughout (#42)
- Issue data model — full lifecycle state machine (`triage` → `backlog` →
  `todo` → `in_progress` → `in_review` → `done`, plus `canceled`/
  `duplicate`), sub-issues, labels, projects, cycles, milestones (#43)
- Append-only event log — every mutation is an auditable event; powers
  the activity feed, insights, and webhooks (#43)
- REST API on Hono + Drizzle/Postgres with an OpenAPI spec (#44, #51)

### Web app

- App shell + dark canvas, single-workspace bootstrap (#46)
- Keyboard-first issue UX — list navigation, Cmd+K palette, quick-create,
  triage inbox, issue detail (#47)
- `?` keymap overlay + `:` command mode (`:state`, `:done`, `:assign`,
  `:comment`, `:open`) (#72)
- Kanban board with legal-move enforcement + keyboard drag (#74)
- Review queue — approve/send-back lane (#70)
- Insights — cycle time, burnup, velocity, actor throughput computed from
  the event log (#75)
- Roadmap — project milestones, start/target windows, timeline view (#79)

### Agents

- Agent identity model — `dok_agt_*` scoped keys, assignable agents,
  actor attribution on every event (#49)
- Human PATs (`dok_pat_*`) + short-lived session JWTs (#51, #52)
- MCP server — full issue/workflow tool surface on stdio and Streamable
  HTTP; hosted passthrough mode takes per-request
  `Authorization`/`x-docketry-workspace` headers for multi-tenant
  endpoints (Klavis Strata path documented) (#54, #86)
- `docketry` CLI — ready/next/claim/done/comment/create, machine-stable
  exit codes (#53)
- Dispatch pipeline — assign/@mention triggers, local CLI adapter,
  external harness delivery with signed webhooks, session timeline (#64,
  #67, #68, #69)
- Agent onboarding pack — `SKILL.md` board rules + harness setup (#57)

### Integrations

- GitHub App — webhook receiver, repo linkage, branch/PR loops,
  bidirectional issue sync (state/comments/labels, conflict events,
  loop prevention) (#62, #63, #77)
- Slack — `/docket` intake, emoji reaction capture, bidirectional thread
  mirroring, signed webhooks, atomic per-thread idempotency (#78)
- Signed outbound webhooks — endpoint CRUD, delivery log, retry sweeper
  (#65)
- Signed inbound webhook endpoints for external triggers (#69)
- Importers — GitHub issues + Linear CSV, idempotent (#66)
- n8n community node + signed webhook trigger (#83)
- Composio toolkit — `DOCKETRY_*` tools via `experimental_createTool`
  (#84)
- OpenRouter-first LLM assist — summarize, triage suggest, duplicate
  detect; opt-in and kill-switched off by default (#76)

### Self-hosting & ops

- One-command Docker Compose stack — postgres + redis (internal only) +
  api (migrations on boot) + web, board in under ten minutes (#85)
- Full deploy guide — env reference, Cloudflare Tunnel and Railway
  paths, upgrades, backup/restore, hardening (#85)
- Performance budgets enforced in CI — 10k-issue fixture, p50/p95 API
  bench, bundle gate, browser vitals, axe a11y suite (#82)
- Security review — Slack intake atomic-claim fix, webhook signature
  coverage, checklist documented (#82)

### Notes

- MIT-licensed. Self-hosting is the primary deployment path; a hosted
  SaaS is out of scope for this repo.
- Postgres 17 + Redis 7 + Node 22. Migrations are forward-only and run
  automatically on API boot.
- Agent-attribution: portions of this codebase were implemented by AI
  agents (Devin, Cursor, Codex) under human direction, per the repo's
  disclosure conventions.

[1.0.0]: https://github.com/duketopceo/tallyline/releases/tag/v1.0.0
