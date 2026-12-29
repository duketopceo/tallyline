# Roadmap

Goal: Tallyline is the tracker Luke runs his projects on (Kate first, then Cairn and the rest), and a serious self-hosted Linear replacement with a non-technical setup path, bring-your-own AI, and an iPhone app.

## Revenue-ready gate (100% definition)

Status: **Open**. Public pricing copy is shipped, but hosted checkout and a compliant iOS purchase path are not live; Stripe/billing is deferred. 100% means every existing roadmap item plus every row below is Done with linked evidence. Self-hosted installs remain free and zero-telemetry by default.

| Gate | Done when | Status | Evidence |
|---|---|---|---|
| R1 Offer and entitlement | Hosted Free/Pro/Business limits, seat/workspace rules, feature gates, invoice/refund policy, and server-side entitlements are fixed and tested; self-host boundaries are documented. | Open | Pricing copy W3 only |
| R2 Checkout and purchase | Hosted web checkout and a compliant iOS purchase path are live; purchase, renewal, cancel, refund, tax, payout, webhook idempotency, and receipt tests pass. | Open | Stripe/billing deferred |
| R3 Conversion optimization | Landing/pricing → trial or free workspace → activation → upgrade is baselined; onboarding and package variants have an experiment log and retention guardrails. | Open | None |
| R4 Ad-ready acquisition funnel | Campaign/UTM and attribution links connect click → signup → workspace activation → upgrade → retained across web and iOS; web landing, iOS App Store listing/ASO, and creative are final. | Open | Landing/pricing exist; no paid-funnel instrumentation |
| R5 Telemetry infrastructure | Hosted analytics, error reporting, and reliability env vars are active; versioned funnel and entitlement events, dashboards, alerts, retention, consent, and PII scrubbing pass tests. Self-host telemetry stays off by default. | Open | Observability code exists; production activation open |
| R6 Operating readiness | Tax/payout, invoices/refunds, support path, cost caps, deploy/rollback, and secret-rotation runbooks are verified. | Open | Partial runbooks |
| R7 Store and revenue smoke | App Store approval for the distributed iOS client, live checkout/purchase, entitlement, cancel/refund, and analytics receipt evidence are linked. | Open | S7 open |

**Living cloud Linear-parity ledger (API · web · iOS + pricing/COGS):** [docs/plans/CE-PLAN.md](./docs/plans/CE-PLAN.md) (updated 2026-11-16). Use that for SIWA identity, undercut-Linear pricing, and next execution slices. This file keeps the shipped U/S status and Luke-gated ops list.

Status is read from `main` and open PR `#286` as of **2026-11-27** (previous full sweep 2026-11-16 at `52cda96`). The cloud beta roadmap is [docs/plans/2026-11-04-1847-feat-tallyline-cloud-beta-roadmap-plan.md](./docs/plans/2026-11-04-1847-feat-tallyline-cloud-beta-roadmap-plan.md); the cloud beta runs without Stripe. Unit specs live in two plans:

- PM-ready program (U1 to U25): [docs/plans/2026-10-17-0000-feat-tallyline-full-roadmap-plan.md](./docs/plans/2026-10-17-0000-feat-tallyline-full-roadmap-plan.md)
- Self-hosted program (S1 to S7): [docs/plans/2026-10-28-0200-feat-ios-client-agent-providers-cli-plan.md](./docs/plans/2026-10-28-0200-feat-ios-client-agent-providers-cli-plan.md), from the [requirements](./docs/brainstorms/2026-10-28-self-hosted-linear-ios-agent-providers-cli-requirements.md)

Every open item sits in exactly one of three lists: buildable by an agent, needs Luke, or deferred.

### Update 2026-11-30 (Design v1.0.0 — PRs #289–#350)

Design v1 shipped: the Follow-first redesign on web (U8) and iOS (U11), one token source and two kits, every surface migrated (U9, U10, U12), and every design gate at zero tolerance (U13). DESIGN.md is 1.0.0, released as `design-v1.0.0`; the iOS build ships as `ios-v1.3.0` through TestFlight. Plan: [docs/plans/2026-11-29-0440-feat-design-v1-follow-agents-plan.md](./docs/plans/2026-11-29-0440-feat-design-v1-follow-agents-plan.md). Follow-ups: #339–#341, #344, #345, #347, #349.

### Update 2026-11-27 (Pace Observability Parity — PR #286)

- **PR `#286` (`feat/observability-pace-parity`):** Brings `tallyline.app` observability up to Pace parity without adding telemetry to self-hosted installs by default:
  - Self error reporting to GlitchTip/Sentry in `apps/api`, `apps/mcp-server`, `apps/push-relay` (`SENTRY_DSN`), and `apps/web` (`NEXT_PUBLIC_SENTRY_DSN` zero-dependency store client keeping JS bundle under 750 KB) with token/cookie/URL/PII scrubbing.
  - Opt-in cookie-free Umami analytics (`NEXT_PUBLIC_UMAMI_WEBSITE_ID`, `data-do-not-track="true"`) on `apps/web` + CSP `connect-src` support.
  - Shared `pg.Pool` reuse in `apps/api` `/health`, fail-closed bearer-protected `GET /metrics` (`METRICS_BEARER_TOKEN`), and structured JSON logging with redacted secret paths.
- **Takeover note:** Once `#286` merges, remaining production activation stays in **Needs Luke** (`U2` R2 object-lock backups + restore drill, `SENTRY_DSN` / `NEXT_PUBLIC_UMAMI_WEBSITE_ID` / `METRICS_BEARER_TOKEN` on prod host, Apple console SIWA env, TestFlight 1.2.1 device check). Agent-ready code slices remain `I5 / #238` and issue close/keep triage on `#232–#237`, `#239`.

## Open: buildable by an agent

PR `#286` (observability parity) is in review. The November cloud-beta units that were in review (#256 U3, #255 U4, #253 U5) and the Settings redesign (#258) are merged. Portfolio overview (`/overview`, `GET /v1/workspaces/:ws/portfolio`) and the GlitchTip error feed are on `main`; see [docs/portfolio.md](./docs/portfolio.md).

W3 (public pricing copy: Free, Pro $8 / Business $14 yearly, self-host free, no checkout) shipped in #283. Next slice (spec in the [intake / agent-first home plan](./docs/plans/2026-11-03-1600-feat-intake-helpdesk-agent-first-home-plan.md) U7):

| Item | Status | Notes |
|---|---|---|
| I5 / #238: iOS home as an agent-first project overview | Open | Active project cards, agents-working strip, issues as a tab. Code can land; a device check still needs Luke. |
| MS-U1: Silver Lining typography & tracking refresh | In Progress | Apple/SwiftUI + Linear tight display rhythm with full Web/Swift token parity (`feat/macro-swiftui-rewrite`). |
| MS-U2: Landing page gallery rewrite | In Progress | Calm Apple/Macro gallery layout with alternating dark/light product frames. |
| MS-U3: Workspace simplification (3-section sidebar) | In Progress | Focused `Inbox`, `Work`, `Repos & Projects` navigation without breaking routes. |
| MS-U4: Per-Repo Portfolio Matrix | In Progress | Scannable sync state, plans progress, active runs, and direct Follow links. |
| MS-U5: P0 Linear & Macro task interactions | In Progress | Inline List/Board toggle, grouping, floating bulk action bar, `@-link` pills. |

Intake helpdesk, public reports, the embeddable client, and the `SECRETS_KEY_MISSING` Settings callout already shipped in #240. Issues #232–#237 and #239 are still open and look done; they need a close/keep pass, not another build.

Skipped by owner decision for now: cloud-beta U2 (needs a device), U11 (environment gate), U12 (board sync). The cloud beta has no Stripe. U6 (web Apple sign-in) is built (#266, tests in #278); the login button stays hidden until the Apple Services ID and host env are set.

## In review

None. As of 2026-11-16 there are no open pull requests on `duketopceo/tallyline`.

## Open: needs Luke

| Item | Status | Notes |
|---|---|---|
| Apple console (OQ4) | Open (Needs Luke) | Enable Sign in with Apple on the iOS App ID, create the web Services ID and return URL, and set `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, and `APPLE_BUNDLE_IDS` (iOS bundle ID audience, usually `app.tallyline.ios`) on the host. Until then the web Apple button does not show, and live iOS Sign in with Apple against `api.tallyline.app` cannot be confirmed. See [docs/auth.md](./docs/auth.md). |
| TestFlight 1.2.1 | Open (Needs Luke) | `ios-v1.2.1` is tagged on #281 (`929142b`). The release workflow [succeeded](https://github.com/duketopceo/tallyline/actions/runs/43846459344) and [the GitHub release](https://github.com/duketopceo/tallyline/releases/tag/ios-v1.2.1) is published. Left: confirm the 1.2.1 build in TestFlight, then pairing and sync on a device. |
| U2 backups | Open (Needs Luke) | Age key custody, bucket object lock, enable the timer, run the restore drill (#165, #172, #178) |
| Observability activation (#286) | Open (Needs Luke) | Configure `SENTRY_DSN` (api, mcp-server, push-relay), `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, and `METRICS_BEARER_TOKEN` on the production host to enable hosted error reporting, cookie-free Umami analytics, and `/metrics` collection. Self-hosted installs stay zero-telemetry by default. |
| U6 production host housekeeping | Open (Needs Luke) | Confirm deletions: orphan redis volume, dangling swarm records, `.env.bak-*` files |
| U11 Kate import | Open (Needs Luke) | Provide the import credential (OQ5); approve each write |
| U21 mobile web | Open (Needs Luke) | Check the installed web app on a phone |
| S1 CLI | Open (Needs Luke) | Live check of `connect` and `doctor` against the hosted server |
| S2 install | Open (Needs Luke) | Publish images and make them public, host and pin the installer, Homebrew tap, Railway template, clean-machine run, S2-U6 reachability spike |
| S3 providers | Open (Needs Luke) | Answer open questions 4 and 5 (OpenAI interest form, which Hermes); spend cap; one live Connect OpenRouter run on a capped account. See the [provider spike](./docs/research/2026-10-ai-providers-spike.md) |
| S5 iOS | Open (Needs Luke) | Done 2026-11-03: S5-U1 (App IDs and App Group) and S5-U8 (the app is on TestFlight; `ios-release.yml` builds the widgets and share extension). Latest tag is `ios-v1.2.1` (2026-11-16, offline share fix #281, plus Apple sign-in fixture tests from #278). Left: confirm pairing and sync on a device with each new build |
| S4 push | Open (Needs Luke) | Run the production push relay with the Apple push key; send one sandbox push to a test build ([docs/push.md](./docs/push.md)) |
| S7 App Store | Open (Needs Luke) | External TestFlight, listing, submission |
| Deploy ownership table | Open (Needs Luke) | Fill the empty table in [docs/deploy.md](./docs/deploy.md#deploy-ownership) |
| Repo sync allowed owners | Open (Needs Luke) | Run `UPDATE workspaces SET repo_sync_allowed_owners = '{duketopceo}'::text[] WHERE slug = 'luke';` on prod Postgres and install GitHub App on remaining 11 `duketopceo` repos |

U3 deploys is no longer a Luke gate. Merges to `main` auto-deploy tallyline.app through [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) on the production host (self-hosted runner labels `self-hosted,tallyline-deploy`). Docs-only, markdown-only, and `apps/ios/` commits are skipped. The last server deploy that ran was #279 (2026-11-13, 1:46 AM MST) and it succeeded; #274 and #279 fixed the backup path and backup env that had been failing those runs. #277 and #281 did not deploy (docs/prototype and iOS only). A tighter sudoers-restricted deploy user on the host remains optional hardening, not a blocker. Manual first-run `--assume-running` is superseded.

The full open-question list is at the end of the requirements document.

Ordered handoff with files and checks: [docs/next-tasks.md](./docs/next-tasks.md).

## Done

| Item | Status | Notes |
|---|---|---|
| Safety (U1, U4, U5, U7, U8; U2/U3 repo side) | Done | #113, #142, #141, #154, #165, #188 |
| PM-ready (U9, U10, U12, U13, U15, U16) | Done | #140, #143, #145, #147, #146, #150, #158, #197, #270 |
| Daily use (U14, U17, U18, U20, U21) | Done | #170, #171, #166, #169, #167, #197 |
| Agent protocol (U19, U22, U23, U24, U25) | Done | #155, #149, #207, #212, #240 |
| S1 CLI | Done | Home screen, grouped help, keychain config, `connect`, `doctor`, browser sign-in (#179, #180, #181, #183, #189) |
| S2 install | Done | `setup`, `stop`/`resume`/`backup`/`update`, installer script, Railway config, `/welcome` checklist (#190, #194) |
| S3 providers | Done | BYOK provider, sealed keys, spend limit, Connect OpenRouter PKCE, break-down/status drafts (#187, #203, #200, #205, #202, #213) |
| S4 mobile server | Done | Redirect schemes, QR pairing, content-free push relay, delta reads and idempotent writes (#182, #186, #184, #206) |
| S5 iOS | Done | Scaffold, pairing, typed client, issue loop, review queue, board tabs, theme, iPad split view (#191, #192, #193, 897088d, #208) |
| S6 iOS | Done | Offline cache/outbox, push routing, widgets, share sheet, App Shortcuts, accessibility (#211, #214, #215, #216, #217, #218, #281) |
| Cloud beta | Done | Write contract C6, team moves, key aliases, web SIWA code, Settings redesign, iOS UI stack (#244–#258, #266, #278) |
| Hosted site | Done | Auto-deploy on merge to `main`, backup path and env fixes (#264, #274, #279) |
| Web chrome | Done | Grouped sidebar, project switcher, public landing, project logos, pricing copy (#271, #280, #275, #276, #283) |
| Account and agents | Done | Profile, password, workspace rename/leave, audit, agent plugins, GlitchTip feed (#272, #268, #269) |
| Design v1.0.0 & Repo sync | Done | Follow-first redesign, Silver Lining v1.0.0 zero-tolerance gates, repo roadmap sync (#289–#354) |
| Release v2.0.0 | Done | #159 |

## Deferred

Revisit when a trigger in the PM-ready plan's Deferred ledger fires: loops, skills registry, WordInk intake, entitlements, account lifecycle, multi-workspace, integration trimming, templates, virtualization. S3-U5 (ChatGPT-plan provider) is deferred by the S3-U1 spike: a shared server does not fit the plan-usage rules, and joining needs an interest form. Revisit if Luke submits it and OpenAI allows shared self-hosted servers. C3 (Stripe + `BILLING=on`) stays deferred until Luke is ready to take money.

## History

[CHANGELOG.md](./CHANGELOG.md). Original product requirements R1 to R25: [docs/plans/2026-10-08-1647-feat-docketry-plan.md](./docs/plans/2026-10-08-1647-feat-docketry-plan.md). Research: [docs/research/2026-10-10-landscape.md](./docs/research/2026-10-10-landscape.md).
