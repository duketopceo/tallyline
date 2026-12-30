# Roadmap

Goal: Tallyline is the tracker Luke runs his projects on (Kate first, then Cairn and the rest), and a serious self-hosted Linear replacement with a non-technical setup path, bring-your-own AI, and an iPhone app.

## Revenue-ready gate (100% definition)

Status: **Open**. Public pricing copy is shipped; hosted checkout and a compliant iOS purchase path are not live. Stripe/billing is deferred. 100% means every existing roadmap item and every gate row below is Done with linked evidence. Self-hosted installs remain free and zero-telemetry by default.

| Gate | Done when | Status | Evidence |
|---|---|---|---|
| R1 Offer and entitlement | Hosted Free/Pro/Business limits, seat/workspace rules, feature gates, invoice/refund policy, and server-side entitlements are fixed and tested; self-host boundaries are documented. | Open | Pricing copy W3 only; gate defined in [#388](https://github.com/duketopceo/tallyline/pull/388) |
| R2 Checkout and purchase | Hosted web checkout and a compliant iOS purchase path are live; purchase, renewal, cancel, refund, tax, payout, webhook idempotency, and receipt tests pass. | Open | Stripe/billing deferred |
| R3 Conversion optimization | Landing/pricing → trial or free workspace → activation → upgrade is baselined; onboarding and package variants have an experiment log and retention guardrails. | Open | None |
| R4 Ad-ready acquisition funnel | Campaign/UTM and attribution links connect click → signup → workspace activation → upgrade → retained across web and iOS; web landing, iOS App Store listing/ASO, and creative are final. | Open | Landing/pricing exist; no paid-funnel instrumentation |
| R5 Telemetry infrastructure | Hosted analytics, error reporting, and reliability env vars are active; versioned funnel and entitlement events, dashboards, alerts, retention, consent, and PII scrubbing pass tests. Self-host telemetry stays off by default. | Open | Observability code merged ([#286](https://github.com/duketopceo/tallyline/pull/286)); production activation open |
| R6 Operating readiness | Tax/payout, invoices/refunds, support path, cost caps, deploy/rollback, and secret-rotation runbooks are verified. | Open | Auto-deploy and rollback workflow exist; tax, payout, billing, and rotation runbooks open |
| R7 Store and revenue smoke | App Store approval for the distributed iOS client, live checkout/purchase, entitlement, cancel/refund, and analytics receipt evidence are linked. | Open | S7 open |

**Living cloud Linear-parity ledger (API · web · iOS + pricing/COGS):** [docs/plans/CE-PLAN.md](./docs/plans/CE-PLAN.md) (updated 2026-11-16). Use it for SIWA identity, undercut-Linear pricing, and next execution slices.

**Program references:**

- Cloud beta roadmap: [docs/plans/2026-11-04-1847-feat-tallyline-cloud-beta-roadmap-plan.md](./docs/plans/2026-11-04-1847-feat-tallyline-cloud-beta-roadmap-plan.md)
- PM-ready program (U1 to U25): [docs/plans/2026-10-17-0000-feat-tallyline-full-roadmap-plan.md](./docs/plans/2026-10-17-0000-feat-tallyline-full-roadmap-plan.md)
- Self-hosted program (S1 to S7): [docs/plans/2026-10-28-0200-feat-ios-client-agent-providers-cli-plan.md](./docs/plans/2026-10-28-0200-feat-ios-client-agent-providers-cli-plan.md)
- Self-hosted requirements: [docs/brainstorms/2026-10-28-self-hosted-linear-ios-agent-providers-cli-requirements.md](./docs/brainstorms/2026-10-28-self-hosted-linear-ios-agent-providers-cli-requirements.md)
- Design v1 plan: [docs/plans/2026-11-29-0440-feat-design-v1-follow-agents-plan.md](./docs/plans/2026-11-29-0440-feat-design-v1-follow-agents-plan.md)

Status snapshot: **2026-12-29**, main `63c2fd2`, **46 open issues**, **1 open PR**. Previous full sweep: 2026-11-27.

## Live site and deploy

`tallyline.app` auto-deploys main through [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) on the production host (self-hosted runner labels `self-hosted,tallyline-deploy`). The workflow runs [ops/deploy.sh](./ops/deploy.sh): backup, Docker build, health checks, revision-label verification, and rollback on failure. Docs-only, markdown-only, and `apps/ios/` commits are skipped.

Latest deploy: [#390](https://github.com/duketopceo/tallyline/pull/390) (`63c2fd2`) [succeeded](https://github.com/duketopceo/tallyline/actions/runs/52661882879) on 2026-12-30 02:33 UTC in 13m43s. Live checks after deploy: `tallyline.app` serves the new hero eyebrow and heading; `api.tallyline.app/health` returns `ok` with Postgres reachable.

## In review

| PR | Branch | Status | Notes |
|---|---|---|---|
| [#391](https://github.com/duketopceo/tallyline/pull/391) | `feat/landing-connect-section` | Open; Argus, typecheck/lint/build, Postgres tests, and dependency audit green; Playwright e2e in progress | Rebalances the landing connect section around MCP, REST, and CLI, with numeric plates 01–03, a CLI workflow example, and Playwright layout coverage. |

No other open pull requests.

## Open: buildable by agents

Live queue: **46 open issues** on GitHub. Grouped by current theme:

| Theme | Open issues |
|---|---|
| Follow, web UI, and iOS follow-ups | [#310](https://github.com/duketopceo/tallyline/issues/310) · [#327](https://github.com/duketopceo/tallyline/issues/327) · [#328](https://github.com/duketopceo/tallyline/issues/328) · [#329](https://github.com/duketopceo/tallyline/issues/329) · [#330](https://github.com/duketopceo/tallyline/issues/330) · [#331](https://github.com/duketopceo/tallyline/issues/331) · [#332](https://github.com/duketopceo/tallyline/issues/332) · [#336](https://github.com/duketopceo/tallyline/issues/336) · [#339](https://github.com/duketopceo/tallyline/issues/339) · [#340](https://github.com/duketopceo/tallyline/issues/340) · [#341](https://github.com/duketopceo/tallyline/issues/341) · [#344](https://github.com/duketopceo/tallyline/issues/344) · [#347](https://github.com/duketopceo/tallyline/issues/347) |
| Design v1 debt: kits, accessibility, lint, baseline gates | [#290](https://github.com/duketopceo/tallyline/issues/290) · [#291](https://github.com/duketopceo/tallyline/issues/291) · [#292](https://github.com/duketopceo/tallyline/issues/292) · [#293](https://github.com/duketopceo/tallyline/issues/293) · [#295](https://github.com/duketopceo/tallyline/issues/295) · [#296](https://github.com/duketopceo/tallyline/issues/296) · [#297](https://github.com/duketopceo/tallyline/issues/297) · [#299](https://github.com/duketopceo/tallyline/issues/299) · [#300](https://github.com/duketopceo/tallyline/issues/300) · [#302](https://github.com/duketopceo/tallyline/issues/302) · [#303](https://github.com/duketopceo/tallyline/issues/303) · [#304](https://github.com/duketopceo/tallyline/issues/304) · [#305](https://github.com/duketopceo/tallyline/issues/305) · [#312](https://github.com/duketopceo/tallyline/issues/312) · [#314](https://github.com/duketopceo/tallyline/issues/314) · [#315](https://github.com/duketopceo/tallyline/issues/315) · [#317](https://github.com/duketopceo/tallyline/issues/317) · [#318](https://github.com/duketopceo/tallyline/issues/318) · [#319](https://github.com/duketopceo/tallyline/issues/319) · [#320](https://github.com/duketopceo/tallyline/issues/320) · [#321](https://github.com/duketopceo/tallyline/issues/321) · [#322](https://github.com/duketopceo/tallyline/issues/322) · [#323](https://github.com/duketopceo/tallyline/issues/323) · [#324](https://github.com/duketopceo/tallyline/issues/324) · [#337](https://github.com/duketopceo/tallyline/issues/337) · [#345](https://github.com/duketopceo/tallyline/issues/345) · [#349](https://github.com/duketopceo/tallyline/issues/349) |
| API, tests, and scale | [#307](https://github.com/duketopceo/tallyline/issues/307) · [#308](https://github.com/duketopceo/tallyline/issues/308) · [#309](https://github.com/duketopceo/tallyline/issues/309) · [#334](https://github.com/duketopceo/tallyline/issues/334) · [#335](https://github.com/duketopceo/tallyline/issues/335) · [#380](https://github.com/duketopceo/tallyline/issues/380) |

## Open: needs Luke

Carried forward from the 2026-11-27 sweep unless newer evidence closes the row.

| Item | Status | Notes |
|---|---|---|
| Apple console (OQ4) | Open | Enable Sign in with Apple on the iOS App ID, create the web Services ID and return URL, and set `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, and `APPLE_BUNDLE_IDS` (iOS bundle ID audience, usually `app.tallyline.ios`) on the host. Until then the web Apple button stays hidden. See [docs/auth.md](./docs/auth.md). |
| TestFlight device check | Open | Latest tagged build is `ios-v1.3.0` (design v1). Confirm pairing and sync on a device. |
| U2 backups | Open | Age key custody, bucket object lock, enable the timer, run the restore drill (#165, #172, #178). |
| Observability activation | Open | Configure `SENTRY_DSN` (api, mcp-server, push-relay), `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID`, and `METRICS_BEARER_TOKEN` on the production host. Self-hosted installs stay zero-telemetry by default. |
| U6 production host housekeeping | Open | Confirm deletions: orphan redis volume, dangling swarm records, `.env.bak-*` files. |
| U11 Kate import | Open | Provide the import credential (OQ5); approve each write. |
| U21 mobile web | Open | Check the installed web app on a phone. |
| S1 CLI | Open | Live check of `connect` and `doctor` against the hosted server. |
| S2 install | Open | Publish images and make them public, host and pin the installer, Homebrew tap, Railway template, clean-machine run, S2-U6 reachability spike. |
| S3 providers | Open | Answer open questions 4 and 5 (OpenAI interest form, which Hermes); spend cap; one live Connect OpenRouter run on a capped account. See the [provider spike](./docs/research/2026-10-ai-providers-spike.md). |
| S5 iOS | Open | Confirm pairing and sync on a device with each new build. |
| S4 push | Open | Run the production push relay with the Apple push key; send one sandbox push to a test build ([docs/push.md](./docs/push.md)). |
| S7 App Store | Open | External TestFlight, listing, submission. |
| Deploy ownership table | Open | Fill the empty table in [docs/deploy.md](./docs/deploy.md#deploy-ownership). |
| Repo sync allowed owners | Open | Run `UPDATE workspaces SET repo_sync_allowed_owners = '{duketopceo}'::text[] WHERE slug = 'luke';` on prod Postgres and install GitHub App on remaining 11 `duketopceo` repos. |

The full open-question list is at the end of the requirements document. Ordered handoff with files and checks: [docs/next-tasks.md](./docs/next-tasks.md).

## Done

| Item | Status | Notes |
|---|---|---|
| Safety (U1, U4, U5, U7, U8; U2/U3 repo side) | Done | #113, #142, #141, #154, #165, #188 |
| PM-ready (U9, U10, U12, U13, U15, U16) | Done | #140, #143, #145, #147, #146, #150, #158, #197, #270 |
| Daily use (U14, U17, U18, U20; U21 code) | Done | #170, #171, #166, #169, #167, #197 |
| Agent protocol (U19, U22, U23, U24, U25) | Done | #155, #149, #207, #212, #240 |
| S1 CLI | Done | Home screen, grouped help, keychain config, `connect`, `doctor`, browser sign-in (#179, #180, #181, #183, #189) |
| S2 install | Done | `setup`, `stop`/`resume`/`backup`/`update`, installer script, Railway config, `/welcome` checklist (#190, #194) |
| S3 providers | Done | BYOK provider, sealed keys, spend limit, Connect OpenRouter PKCE, breakdown/status drafts (#187, #203, #200, #205, #202, #213) |
| S4 mobile server | Done | Redirect schemes, QR pairing, content-free push relay, delta reads, idempotent writes (#182, #186, #184, #206) |
| S5 iOS | Done | Scaffold, pairing, typed client, issue loop, review queue, board tabs, theme, iPad split view (#191, #192, #193, 897088d, #208) |
| S6 iOS | Done | Offline cache/outbox, push routing, widgets, share sheet, App Shortcuts, accessibility (#211, #214, #215, #216, #217, #218, #281) |
| Cloud beta | Done | Write contract C6, team moves, key aliases, web SIWA code, Settings redesign, iOS UI stack (#244–#258, #266, #278) |
| Hosted site | Done | Auto-deploy on merge to main, backup path and env fixes (#264, #274, #279) |
| Web chrome and landing | Done | Grouped sidebar, project switcher, public landing, project logos, pricing copy, Dispatch visual system, Art Deco Gold redesign, hero typography scale (#271, #280, #275, #276, #283, #386, #390) |
| Account, agents, observability | Done | Profile, password, workspace rename/leave, audit, agent plugins, GlitchTip feed, pace-parity observability code (#272, #268, #269, #286) |
| Design v1.0.0 and repo sync | Done | Follow-first redesign, Silver Lining v1.0.0 zero-tolerance gates, repo roadmap sync (#289–#354) |
| Release v2.0.0 | Done | #159 |

## Deferred

Revisit when a trigger in the PM-ready plan's Deferred ledger fires: loops, skills registry, WordInk intake, entitlements, account lifecycle, multi-workspace, integration trimming, templates, virtualization. S3-U5 (ChatGPT-plan provider) is deferred by the S3-U1 spike: a shared server does not fit the plan-usage rules, and joining needs an interest form. Revisit if Luke submits it and OpenAI allows shared self-hosted servers. C3 (Stripe + `BILLING=on`) stays deferred until Luke is ready to take money.

## History

[CHANGELOG.md](./CHANGELOG.md). Original product requirements R1 to R25: [docs/plans/2026-10-08-1647-feat-docketry-plan.md](./docs/plans/2026-10-08-1647-feat-docketry-plan.md). Research: [docs/research/2026-10-10-landscape.md](./docs/research/2026-10-10-landscape.md).
