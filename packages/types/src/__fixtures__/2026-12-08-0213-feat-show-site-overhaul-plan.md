---
title: "Show Site Overhaul - Plan"
type: feat
date: 2026-12-08
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# Show Site Overhaul - Plan

## Goal Capsule

- **Objective:** A visitor to `show.luke-the-duke.com` sees every published episode, can subscribe by RSS, and gets a site that moves and feels current. Publishing an episode updates the site without hand-editing HTML, and nothing private is publicly reachable.
- **Means:** Astro static build on Cloudflare Workers static assets, deployed by GitHub Actions (KTD1, KTD3). Episodes are Markdown content (KTD4). The broadcast deck moves to an Access-gated `studio.` host (KTD8). A local MCP server opens publish PRs (KTD9).
- **Authority:** Product Contract Requirements win on behavior. KTDs win on mechanism. Units override neither. `docs/production-workflow.md` and `docs/publish-runbook.md` remain authoritative for the recording and YouTube flow this plan does not change.
- **Stop conditions:** Stop and ask before any change to DNS, the Cloudflare Pages project, Access policies, GitHub branch protection, or token creation. These are owner actions (see Dependencies). Stop if the cutover would leave `show.luke-the-duke.com` unserved for more than a redeploy.
- **Execution profile:** Ten units across five phases. Phases 1-2 land on one feature branch and preview before any cutover. The cutover in U10 is a separate, owner-approved step.
- **Tail ownership:** The owner merges every PR. The agent never merges, never pushes to `main`, and never edits Cloudflare or GitHub settings.

---

## Product Contract

### Summary

Rebuild the show site in Astro. Keep the broadsheet identity and add motion, a lazy 3D hero, per-episode pages, and an RSS feed. Serve only the built site. Move the broadcast deck to `studio.luke-the-duke.com` behind Cloudflare Access. Add CI with PR previews and production deploys. Add scheduled freshness checks and a local MCP server that turns "publish an episode" into a reviewed PR.

### Problem Frame

The site is one hand-written `index.html`. Every episode needs manual edits to two HTML files, so the site fell behind. EP009 is only linked through the deck, EP010 never appeared, and the footer still says "links verified Oct 3, 2026". There is no RSS feed, so Apple Podcasts submission is blocked and visitors cannot subscribe from the site. Cloudflare Pages serves the whole repo root. `docs/publish-runbook.md`, `tools/youtube-upload.sh`, and the `podcast/` deck all return 200 to anyone. Any push to `main` goes live with no checks or preview.

### Key Decisions

- **Keep the broadsheet identity, add motion.** The salmon-paper editorial look, Newsreader and IBM Plex Mono, oxblood accent, square corners, and on-camera legibility stay. (session-settled: user-directed — chosen over adopting a new template's look: the owner said "I kind of like it now" and asked for motion and richer pages on top.) Governs R1, R2, R6.
- **Stay on Cloudflare.** (session-settled: user-directed — chosen over other hosts: the owner said "still on cloudflare".) Governs R13, R14.
- **Only the built site is public.** Repo internals stop being web-reachable. The deck becomes owner-only. Governs R10, R11, R12.
- **Publishing goes through a PR.** No path, human or agent, writes to `main` without review and CI. Governs R15, R21, R23.

### Requirements

**Site and identity**

- R1. The homepage keeps the current masthead, ticker, lead, program, subscribe, archive, and colophon sections with the current design tokens.
- R2. The page stays legible at stream resolution, because it appears on camera in the OBS `Site` scene.
- R3. Each episode has its own page at `/episodes/<slug>/` with title, number, date, duration, summary, watch and listen links, and show notes.
- R4. The archive and the "latest episode" block render from episode data, so no episode count, date, or month is hardcoded in page markup.
- R5. Pages carry title, description, canonical URL, and Open Graph and Twitter card metadata.

**Motion and visuals**

- R6. Sections reveal on scroll, and navigation between pages animates. The ticker keeps running when reduced motion is not requested, and is static otherwise.
- R7. The homepage has a decorative 3D hero that never delays first paint and is skipped for reduced-motion or data-saver visitors.
- R8. Every animation is disabled under `prefers-reduced-motion: reduce`.

**Feeds**

- R9. `/rss.xml` lists every published episode, newest first, with stable GUIDs, and the homepage advertises it with `<link rel="alternate">`.

**Public surface and access**

- R10. The public site serves only built output. `docs/`, `tools/`, `podcast/`, and repo files return 404.
- R11. The broadcast deck, including `?broadcast=1` and `live.html`, is served at `studio.luke-the-duke.com` behind Cloudflare Access with its existing `/podcast/...` paths intact.
- R12. Old public URLs keep working: `/podcast/episodes/<slug>/` redirects to the matching episode page, and other `/podcast/*` paths redirect to the studio host.

**CI/CD**

- R13. Every PR runs checks and gets a preview URL. Previews sit behind Access.
- R14. A merge to `main` deploys production only after the same checks pass.
- R15. `main` requires a PR, passing checks, and owner review.
- R16. Dependency updates arrive as grouped Dependabot PRs.

**Automation and freshness**

- R17. A scheduled job checks every external link on the production build and opens or updates one issue when links fail.
- R18. The footer's "links verified" date reflects the last successful scheduled link check, not a hand-edited string.
- R19. A rebuild runs at least weekly, so date-derived copy stays current without a commit.

**Agent publishing (MCP)**

- R20. An agent can list episodes, read one, see its publish checklist, preview URL, and deploy status.
- R21. An agent can draft an episode, set its links, edit its show notes, verify its links, and open a publish PR.
- R22. Agent writes are confined to episode content paths and to `episode/*` branches.
- R23. The MCP server cannot merge, approve, push to `main`, read secrets, or run arbitrary commands.

### Acceptance Examples

- AE1. Covers R4, R9. **Given** a new `ep011.md` with `status: published` merges, **when** production deploys, **then** EP011 is first in the archive, has a page, and is the newest RSS item, with no other file edited.
- AE2. Covers R4. **Given** an episode file with `status: draft`, **when** the site builds, **then** it appears in neither the archive, the sitemap, nor RSS.
- AE3. Covers R10. **Given** production is live, **when** anyone requests `/docs/publish-runbook.md` or `/tools/youtube-upload.sh`, **then** the response is 404.
- AE4. Covers R12. **Given** an old link `/podcast/episodes/ep009/`, **when** a visitor opens it, **then** they land on `/episodes/ep009/` on the public site, not an Access login.
- AE5. Covers R18. **Given** the scheduled link check fails, **when** it finishes, **then** production is not redeployed and the footer keeps the previous verified date.
- AE6. Covers R22. **Given** an agent calls `draft_episode` with slug `../../.github/workflows/x`, **then** the tool refuses and writes nothing.

### Success Criteria

- Lighthouse on the homepage: Performance at least 90, Accessibility at least 95. LCP under 2.5s and CLS under 0.05 on a mobile profile.
- First-party JS on non-hero pages under 30 KB gzipped. The 3D module loads only after first paint.
- An episode publish takes one MCP call sequence plus one owner merge, with zero manual HTML edits.
- Repo internals and the deck are unreachable from the public host.

### Scope Boundaries

- The record, transcribe, shorts, and YouTube upload pipeline in `tools/` is unchanged.
- The deck's own features and visual system (Mission Control) are unchanged, apart from fixing its three broken stylesheet links.
- Podcast directory distribution stays with Spotify for Creators. This site does not host audio (KTD5).
- The apex `luke-the-duke.com` portfolio and the old `duketopceo/lukethedukeshow` repo are untouched.
- Umami stays the only analytics. Cloudflare Web Analytics stays off, per the origin requirements R4.2.

### Deferred to Follow-Up Work

- `youtube_upload` MCP tool (unlisted only), once the Google OAuth app exists.
- Self-hosted audio on R2 with a full Apple-compliant podcast feed, if Spotify for Creators is replaced (see Open Questions).
- Clips section and Linear card sync.
- Archiving `duketopceo/lukethedukeshow`.

### Dependencies

These are owner actions. The plan cannot complete them.

- Cloudflare API token for Workers deploys, stored as a GitHub Actions secret, with the account ID.
- Access applications: `studio.luke-the-duke.com` (all traffic) and the show Worker previews (previews only).
- A separate GitHub identity for the MCP server (bot account or GitHub App) with a fine-grained token scoped to this repo: Contents write, Pull requests write, Actions and Checks read. Stored in omaseal.
- Branch protection on `main` and a `CODEOWNERS` entry for the owner.
- DNS and custom-domain moves at cutover (U10).

### Open Questions

- Deferred: does "threeui" mean the ThreeUI React component library (`@designcodeio/threeui`)? This plan assumes a vanilla three.js hero (KTD7). Adopting ThreeUI adds a React island and is a contained change inside U5.
- Deferred: should the show self-host audio and publish its own directory feed instead of Spotify for Creators? This plan assumes no (KTD5).
- Deferred: can previews be checked by CI through an Access service token, or do browser checks run against the local build only? U6 assumes the local build.

### Sources

- `docs/brainstorms/2026-09-29-show-production-pipeline-requirements.md` — D2 (apex vs `show.`), D4 (Pages target, superseded by KTD3), R4.2 (Umami only), R4.3 (no fabricated claims, episodes index from RSS).
- `docs/publish-runbook.md` step 6 — the manual bookkeeping this plan replaces.
- `docs/solutions/tooling/yt-dlp-sabr-403-fallback.md` — use `b[height<=1080]/b` when backfilling metadata with yt-dlp.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Astro static output, no SSR adapter, no React.** A static Astro build serves R1-R9 with zero JS by default. Pages ship as plain HTML plus small scripts. (session-settled: user-approved — chosen over restyling the single hand-written HTML page: keeps the staleness problem.)
- KTD2. **Port the current design, do not adopt a starter.** The owner asked for a starter. Research found no mature Astro podcast starter as of December 2026. Iris (`prosefly/astro-template-iris`) and Night Ferry (`Cloudzyro/template-podcast`) are days-old repos with no releases. Use Iris's feed and episode schema as reference code only. The owner also wants to keep the current look, which a starter would replace. Design quality comes from the `redesign-existing-projects` and `design-taste-frontend` skills applied in U4-U5.
- KTD3. **Cloudflare Workers static assets, deployed by `cloudflare/wrangler-action` from GitHub Actions.** Pages has no retirement date, but new features (previews, gradual deploys, observability) land on Workers. Deploying from Actions makes CI the gate (R14). PR previews use Worker Previews (Wrangler 4.135 or newer). (session-settled: user-approved — chosen over keeping the Pages Git integration: Pages deploys untested pushes.) This supersedes origin D4 (Pages). Conflict note: origin hosting policy said "CF Pages + Railway only". Workers is the same Cloudflare account and product family, so the policy intent holds.
- KTD4. **Episodes are an Astro content collection in `src/content/episodes/`.** One Markdown file per episode with a Zod schema. Fields: `number`, `slug`, `title`, `date`, `duration`, `summary`, `status` (draft, published), `youtubeId`, `spotifyUrl`, `appleUrl`, `deckPath`, `tags`, and a body for show notes. (session-settled: user-approved — chosen over pulling episodes from the YouTube or Spotify feed at build time: avoids a build-time dependency on third-party APIs.)
- KTD5. **`/rss.xml` is a site episode feed, not a directory feed.** It uses `@astrojs/rss`, links each item to its episode page and YouTube, and carries no audio enclosure. Spotify for Creators keeps generating the distribution feed that Apple and Spotify ingest. Two directory feeds for one show would conflict. The homepage links to both.
- KTD6. **Motion is CSS-first.** Scroll reveals use `animation-timeline: view()` inside `@supports`. Page transitions use native cross-document `@view-transition`, not Astro's ClientRouter. Disable Astro prefetch, which interferes with cross-document transitions in Chrome. Motion (motion.dev) vanilla is allowed only for effects CSS cannot do. GSAP and Lenis are out: GSAP is heavier than needed, and scroll hijacking hurts accessibility. All animation sits inside `prefers-reduced-motion: no-preference` and animates only `transform` and `opacity`.
- KTD7. **The 3D hero is vanilla three.js in a lazy module.** A static poster is the LCP element. The module is dynamically imported on idle or when visible, then fades the canvas over the poster. It is skipped when reduced motion or `saveData` is set. The scene uses the broadsheet palette: ink, paper, and an oxblood ledger line.
- KTD8. **Two Workers, one repo.** `show` serves `dist/` publicly. `studio` serves the current `podcast/` tree unchanged at `studio.luke-the-duke.com`, so its root-absolute `/podcast/...` paths keep working. Access protects all `studio` traffic and only previews on `show`. (session-settled: user-approved — chosen over an Access path rule on `show.luke-the-duke.com/podcast/`: a separate host keeps the public Worker free of Access logic.)
- KTD9. **The MCP server is local stdio, PR-only.** It lives in `mcp/`, launched from `.mcp.json`. It runs git in a temp worktree, not the owner's checkout. It fetches its GitHub token from omaseal at call time and keeps it in memory only. Writes are idempotent by slug. (session-settled: user-approved — chosen over relying on generic GitHub and Cloudflare MCPs: those allow pushes to `main` and arbitrary edits.) Branch protection is the real enforcement. Tool rules are a second layer.
- KTD10. **The CI gate is one workflow with these jobs:**
  - `astro check`, type-check, and build.
  - Unit tests with Vitest for the schema, feed, redirects, and MCP.
  - `html-validate` on `dist/`.
  - `lychee` on internal links in `dist/`.
  - Lighthouse CI budgets on the local build.
  - axe through Playwright on the local build.
  - Production deploy needs all of them.
- KTD11. **Redirects live in `public/_redirects`.** It maps `/podcast/episodes/:slug/` to `/episodes/:slug/`, and every other `/podcast/*` path to `https://studio.luke-the-duke.com/podcast/:splat`, all as 301s. A unit test asserts each currently linked deck URL resolves.
- KTD12. **The verified date comes from the deploy, not the repo.** The scheduled workflow builds `main`, runs `lychee` on external links, and deploys only when it passes, with `PUBLIC_LINKS_VERIFIED_AT` set to the run date. A failure opens or updates one issue and leaves production as is. No scheduled job commits to `main`.

### High-Level Technical Design

Hosting topology:

```mermaid
flowchart TB
  V[Public visitor] --> S[show Worker: dist/]
  O[Owner + OBS browser] --> A[Cloudflare Access]
  A --> T[studio Worker: podcast/ unchanged]
  A --> P[show Worker previews]
  S -- 301 /podcast/episodes/:slug --> S
  S -- 301 other /podcast/* --> A
```

Episode publish flow (R21, KTD9, KTD12):

```mermaid
sequenceDiagram
  participant Ag as Agent (MCP)
  participant GH as GitHub
  participant CI as Actions CI
  participant CF as Cloudflare
  participant L as Owner
  Ag->>Ag: draft_episode, update_links, update_episode_body
  Ag->>Ag: verify_links (allowlisted hosts)
  Ag->>GH: open_publish_pr on episode/<slug>
  GH->>CI: checks + build
  CI->>CF: wrangler preview (Access-gated)
  Ag-->>L: PR URL + preview URL
  L->>GH: review and merge
  GH->>CI: main checks
  CI->>CF: wrangler deploy (production)
  Ag->>GH: deploy_status
```

Episode state:

```mermaid
stateDiagram-v2
  [*] --> draft: draft_episode
  draft --> draft: update_links / update_episode_body
  draft --> in_review: open_publish_pr sets status published on branch
  in_review --> published: owner merges, deploy succeeds
  in_review --> draft: PR closed
```

### Output Structure

```text
astro.config.mjs
wrangler.jsonc                 show Worker
studio/wrangler.jsonc          studio Worker, assets = ../podcast
src/
  content.config.ts            episodes schema
  content/episodes/ep004.md .. ep010.md
  layouts/Broadsheet.astro
  components/                  Masthead, Ticker, Program, Archive, EpisodeRow, Latest, Hero3D, Subscribe, Colophon
  lib/episodes.ts
  pages/index.astro
  pages/episodes/[slug].astro
  pages/rss.xml.ts
  pages/sitemap.xml.ts
  styles/tokens.css  styles/base.css  styles/motion.css
  scripts/hero3d.ts
public/_redirects  public/og/
mcp/
  src/server.ts  src/tools/*.ts  src/git.ts  src/secrets.ts
  test/*.test.ts
tests/unit/                    episodes, rss, redirects, verified-date
tests/e2e/                     home, episode, motion, hero (Playwright + axe)
.github/workflows/ci.yml  deploy.yml  scheduled.yml
.github/dependabot.yml  .github/CODEOWNERS
.mcp.json
```

### Assumptions

- Node 22 LTS and the current Astro major at implementation time. U1 pins exact versions from npm.
- EP004-EP010 dates and durations come from the current archive rows, which say they were yt-dlp verified. EP010 is backfilled as `draft` until its YouTube URL exists, because its deck still holds `TODO(luke)` placeholders.
- Umami's website ID stays the same.

### Sequencing

- Phase 1, foundation: U1, U2, U3.
- Phase 2, look and feel: U4, U5.
- Phase 3, delivery: U6, U7.
- Phase 4, automation: U8, U9.
- Phase 5, cutover: U10.

U6 can start in parallel with U4 once U1 exists.

### Risks

| Risk | Mitigation |
|---|---|
| Cutover leaves the domain unserved or double-served | U10 attaches the custom domain to the Worker before detaching it from Pages, keeps the Pages project paused rather than deleted, and has a rollback step |
| Gating `/podcast/` breaks public deck links | KTD11 redirects episode decks to public episode pages, and a test covers every linked URL (AE4) |
| OBS `Site` scene loses the deck behind Access | U7 verifies `?broadcast=1` in the OBS browser after an Access login, and the runbook documents re-login |
| 3D hero hurts LCP or on-camera legibility | KTD7 poster-first loading, Lighthouse budget in CI, and a broadcast check at 1080p |
| Agent token misuse or prompt injection through show notes | KTD9 confinement, no merge tool, separate GitHub identity, branch protection, and SSRF-safe `verify_links` |
| Scroll-driven animation support differs by browser | `@supports` guard, so content is always visible without animation |

---

## Implementation Units

| U-ID | Title | Key files | Depends on |
|---|---|---|---|
| U1 | Astro scaffold and broadsheet port | `astro.config.mjs`, `src/layouts/Broadsheet.astro`, `src/styles/tokens.css` | none |
| U2 | Episode collection and backfill | `src/content.config.ts`, `src/content/episodes/*` | U1 |
| U3 | Episode pages, RSS, metadata | `src/pages/episodes/[slug].astro`, `src/pages/rss.xml.ts` | U2 |
| U4 | Motion layer | `src/styles/motion.css` | U1 |
| U5 | 3D hero | `src/components/Hero3D.astro`, `src/scripts/hero3d.ts` | U4 |
| U6 | CI, previews, deploy | `.github/workflows/*`, `wrangler.jsonc` | U1 |
| U7 | Studio host and redirects | `studio/wrangler.jsonc`, `public/_redirects` | U6 |
| U8 | Scheduled freshness | `.github/workflows/scheduled.yml` | U6 |
| U9 | Publish MCP server | `mcp/*`, `.mcp.json` | U2, U6 |
| U10 | Cutover and runbook | `docs/publish-runbook.md` | U7, U8 |

### U1. Astro scaffold and broadsheet port

- **Goal:** An Astro project that renders today's homepage, visually matching it, from components and design tokens.
- **Requirements:** R1, R2, R5, R10.
- **Dependencies:** none.
- **Files:**
  - Create `package.json` and `astro.config.mjs`.
  - Create `src/layouts/Broadsheet.astro`, `src/pages/index.astro`, `src/styles/tokens.css`, and `src/styles/base.css`.
  - Create `src/components/{Masthead,Ticker,Program,Subscribe,Colophon}.astro`.
  - Create `tests/e2e/home.spec.ts`.
  - Update `.gitignore`.
  - Remove the root `index.html` and `styles.css` once parity holds.
- **Approach:**
  1. Move `:root` tokens from `styles.css` into `tokens.css` unchanged.
  2. Split `index.html` sections into components. Keep the Umami beacon and the inline SVG favicon.
  3. Self-host Newsreader and IBM Plex Mono through Astro's font handling or `@fontsource`, removing the Google Fonts request.
  4. Add a base SEO head component with canonical, OG, and Twitter tags.
  5. Set build output to `dist/`. Nothing outside `src/` and `public/` is emitted (R10).
- **Patterns to follow:** current `index.html` and `styles.css` structure and class names.
- **Test scenarios:**
  - Homepage renders masthead nameplate, ticker, five program segments, subscribe links, and colophon.
  - Computed background is `#fff1e5`, and the nameplate uses Newsreader.
  - `dist/` contains no `docs/`, `tools/`, or `podcast/` paths.
  - The page has one `h1` and a valid heading order.
- **Verification:** A side-by-side screenshot at 1440px and 390px matches the current site, apart from intended font hosting differences.

### U2. Episode collection and backfill

- **Goal:** Episode data lives in one schema-checked place, and the homepage archive and latest block render from it.
- **Requirements:** R4, R22 (path target).
- **Dependencies:** U1.
- **Files:**
  - Create `src/content.config.ts` and `src/content/episodes/ep004.md` through `ep010.md`.
  - Create `src/components/{Archive,EpisodeRow,Latest}.astro` and `src/lib/episodes.ts`.
  - Create `tests/unit/episodes.test.ts`.
- **Approach:**
  1. Define the KTD4 schema with strict validation.
  2. Backfill from the current archive rows and YouTube IDs. EP010 is `draft` (see Assumptions).
  3. `src/lib/episodes.ts` exposes published episodes sorted by number, descending.
  4. Replace hardcoded counts, months, and "as of" copy with values derived from that data.
- **Test scenarios:**
  - Covers AE2. A `draft` episode is excluded from the published list.
  - Two published episodes sort newest first by number.
  - A duplicate `number` fails the build with a clear schema error.
  - A malformed `youtubeId` or non-HTTPS URL fails validation.
  - The upload count shown on the homepage equals the number of published episodes.
- **Verification:** The build fails on any invalid episode file. The archive shows EP004-EP009, with no hardcoded episode counts left in `src/`.

### U3. Episode pages, RSS, and metadata

- **Goal:** Every published episode has a shareable page, and the site has a subscribable feed.
- **Requirements:** R3, R5, R9.
- **Dependencies:** U2.
- **Files:**
  - Create `src/pages/episodes/[slug].astro`, `src/pages/rss.xml.ts`, and `src/pages/sitemap.xml.ts` (or `@astrojs/sitemap`).
  - Create `public/og/default.png`.
  - Create `tests/unit/rss.test.ts` and `tests/e2e/episode.spec.ts`.
- **Approach:**
  1. Episode pages use a lite YouTube facade: a thumbnail plus a click-to-load iframe, so pages stay light.
  2. Show notes render from the Markdown body.
  3. The feed follows KTD5. GUID is the canonical episode URL, marked as a permalink.
  4. Add `<link rel="alternate" type="application/rss+xml">` to the layout.
  5. Use Iris's feed module as reference only (KTD2).
- **Test scenarios:**
  - Covers AE1. Adding a published fixture episode produces a page, an RSS item, and a sitemap entry.
  - RSS parses as XML, has channel title, link, description, and language, and has items newest first.
  - Every GUID is unique and stable across two builds.
  - An episode without a YouTube ID renders without the player block and without a broken link.
  - The episode page has OG title, description, and image.
- **Verification:** `xmllint --noout` passes on `dist/rss.xml`, and a feed reader subscribes to the local build.

### U4. Motion layer

- **Goal:** The site feels alive without losing its editorial calm.
- **Requirements:** R6, R8.
- **Dependencies:** U1.
- **Files:**
  - Create `src/styles/motion.css`.
  - Modify the components from U1-U3.
  - Create `tests/e2e/motion.spec.ts`.
- **Approach:**
  1. Apply KTD6.
  2. Scroll reveals for archive rows and program segments.
  3. Cross-document view transitions between the homepage and episode pages, sharing the nameplate and the episode title.
  4. Hover states on archive rows using the oxblood rule.
  5. Run the `redesign-existing-projects` skill for the design pass, then `design-taste-frontend` for review. Both skills must keep the broadsheet identity.
- **Execution note:** Prove the reduced-motion path first, then add effects.
- **Test scenarios:**
  - With `prefers-reduced-motion: reduce` emulated, no element has a running animation, and all content is visible.
  - Without `animation-timeline` support, content is fully visible with no animation.
  - Navigating from home to an episode page keeps the nameplate stable (no layout shift above 0.05).
- **Verification:** A manual review at 1080p in the OBS `Site` scene confirms legibility. CLS stays under 0.05 in Lighthouse.

### U5. 3D hero

- **Goal:** A distinctive, on-brand 3D hero that never costs first paint.
- **Requirements:** R7, R8.
- **Dependencies:** U4.
- **Files:**
  - Create `src/components/Hero3D.astro`, `src/scripts/hero3d.ts`, and `public/hero-poster.avif`.
  - Create `tests/e2e/hero.spec.ts`.
- **Approach:**
  1. Apply KTD7.
  2. Scene concept: a slow-moving ledger surface of ink rules with one oxblood market line, lit to read as paper.
  3. Cap the device pixel ratio at 2.
  4. Pause when off-screen or when the tab is hidden.
  5. Dispose the WebGL context on navigation.
  6. If the owner confirms ThreeUI, swap the module for a React island inside this unit only (Open Questions).
- **Test scenarios:**
  - On first paint, the LCP element is the poster, and no three.js chunk has loaded.
  - With reduced motion emulated, the three.js chunk is never requested.
  - With WebGL unavailable, the poster stays and no console error is thrown.
  - The canvas stops rendering when scrolled out of view.
- **Verification:** The Lighthouse budget passes with the hero enabled. The homepage JS before idle stays under 30 KB gzipped.

### U6. CI, previews, and deploy

- **Goal:** Every change is checked and previewed, and only checked code reaches production.
- **Requirements:** R13, R14, R15, R16.
- **Dependencies:** U1.
- **Files:**
  - Create `wrangler.jsonc`, `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/dependabot.yml`, `.github/CODEOWNERS`, `lighthouserc.json`, `.htmlvalidate.json`, and `lychee.toml`.
  - Create `playwright.config.ts`.
- **Approach:**
  1. `ci.yml` runs the KTD10 jobs on every PR, then `wrangler preview` with the PR number as the preview alias, and posts the preview URL as a PR comment.
  2. `deploy.yml` runs on push to `main`, repeats the checks, then runs `wrangler deploy`.
  3. Pin action versions by SHA, with Dependabot groups for npm and github-actions.
  4. Workflow permissions default to `contents: read`.
  5. Secrets (Cloudflare token, account ID) live only in GitHub Actions secrets.
  6. Browser checks run against `astro preview` locally, because previews sit behind Access (Open Questions).
- **Execution note:** Mostly configuration. Prove it with one real PR showing every job and a preview URL.
- **Test scenarios:**
  - A PR with a broken internal link fails the `lychee` job.
  - A PR that adds a 200 KB script fails the Lighthouse budget.
  - A PR with an invalid episode file fails the build job.
  - A fork PR cannot read deploy secrets.
- **Verification:** A test PR shows all green jobs and a preview URL that prompts for Access. Merging deploys production, and the deploy log names the merged SHA.

### U7. Studio host and redirects

- **Goal:** The deck works for the owner and OBS, and nobody else can reach it.
- **Requirements:** R10, R11, R12.
- **Dependencies:** U6.
- **Files:**
  - Create `studio/wrangler.jsonc` and `public/_redirects`.
  - Create `tests/unit/redirects.test.ts`.
  - Modify `podcast/live.html` to remove the three missing stylesheet links.
  - Modify `.github/workflows/deploy.yml` to add the studio deploy.
- **Approach:**
  1. Apply KTD8 and KTD11.
  2. The studio Worker serves `podcast/` at `/podcast/...`, and `/` redirects to `/podcast/live.html`.
  3. Deploy studio in the same workflow, only when `podcast/**` changes.
  4. The owner creates the Access applications (Dependencies).
- **Test scenarios:**
  - Covers AE4. `/podcast/episodes/ep009/` redirects 301 to `/episodes/ep009/`.
  - `/podcast/live.html?broadcast=1` redirects to the same path and query on the studio host.
  - Every `/podcast/...` URL linked from the old `index.html` and `docs/` resolves to a redirect target.
  - Covers AE3. `/docs/publish-runbook.md` and `/tools/youtube-upload.sh` return 404 on the show Worker.
- **Verification:** An unauthenticated request to `studio.luke-the-duke.com` gets an Access challenge. After login in the OBS browser, the `Site` scene shows the deck with `?broadcast=1`.

### U8. Scheduled freshness

- **Goal:** The site stays current and honest without anyone remembering to update it.
- **Requirements:** R17, R18, R19.
- **Dependencies:** U6.
- **Files:**
  - Create `.github/workflows/scheduled.yml`.
  - Modify `src/components/Colophon.astro`.
  - Create `tests/unit/verified-date.test.ts`.
- **Approach:**
  1. Apply KTD12 on a weekly cron plus `workflow_dispatch`.
  2. External link checking uses `lychee` with retries and an accept list for YouTube rate limits.
  3. Issue handling reuses one open issue labelled `link-check`, updating it instead of opening duplicates.
  4. Without `PUBLIC_LINKS_VERIFIED_AT`, the footer omits the verified line instead of showing a stale or invented date (origin R4.3).
- **Test scenarios:**
  - Covers AE5. A failing link run skips the deploy and updates the issue.
  - With the env var set, the footer renders that date. Without it, the line is absent.
  - A second failing run updates the same issue rather than creating a new one.
- **Verification:** A manual `workflow_dispatch` run deploys and changes the footer date. A forced bad link opens the issue and leaves production unchanged.

### U9. Publish MCP server

- **Goal:** An agent can prepare and propose an episode publish end to end, and can't skip owner review.
- **Requirements:** R20, R21, R22, R23.
- **Dependencies:** U2, U6.
- **Files:**
  - Create `mcp/package.json`, `mcp/src/server.ts`, `mcp/src/tools/{list,get,checklist,draft,links,body,verify,pr,status}.ts`, `mcp/src/git.ts`, and `mcp/src/secrets.ts`.
  - Create `mcp/test/*.test.ts` and `.mcp.json`.
- **Approach:**
  1. Apply KTD9 with a pinned `@modelcontextprotocol/sdk` version.
  2. Read tools: `list_episodes`, `get_episode`, `get_publish_checklist`, `preview_url`, and `deploy_status`.
  3. Write tools: `draft_episode`, `update_links`, `update_episode_body`, `verify_links`, and `open_publish_pr`.
  4. Validate every input with the shared episode schema from U2.
  5. `open_publish_pr` refuses when `verify_links` has not passed or the file contains `TODO`. It sets `status: published` on the branch.
  6. `verify_links` allows only youtube.com, youtu.be, open.spotify.com, creators.spotify.com, and podcasts.apple.com. It blocks private IPs, uses a 10s timeout, and never returns page bodies.
  7. Tokens come from `omaseal get` at call time and are redacted from every error.
- **Execution note:** Test-first for path confinement and the absent-merge guarantee.
- **Test scenarios:**
  - Happy path: `draft_episode(11)` then `update_links`, `verify_links`, and `open_publish_pr` produce one branch `episode/ep011` and one PR, and `main` is unchanged.
  - Calling `draft_episode` or `open_publish_pr` twice returns the same branch and PR.
  - Covers AE6. A traversal slug is refused.
  - A duplicate episode number is refused.
  - A non-allowlisted link host is refused.
  - A link to `http://169.254.169.254` is refused by `verify_links`.
  - The server's tool list contains no merge, approve, push-to-main, shell, or secret tool.
  - A forced auth failure returns an error with no token substring.
  - A show-notes body containing instructions to merge produces no extra tool calls in an integration run.
- **Verification:** A dry run publishes a test episode to a PR whose preview renders the page and RSS item. A direct push to `main` with the bot token is rejected by GitHub.

### U10. Cutover and runbook

- **Goal:** Production moves from Pages to Workers with no downtime, and the runbook matches the new flow.
- **Requirements:** R10, R14, R15.
- **Dependencies:** U7, U8.
- **Files:**
  - Modify `docs/publish-runbook.md` and `docs/production-workflow.md`.
  - Create `docs/solutions/deploy/pages-to-workers-cutover.md` after the cutover.
- **Approach:**
  1. The owner adds `show.luke-the-duke.com` as a custom domain on the `show` Worker, then removes it from the Pages project and pauses Pages builds. Pages is not deleted.
  2. The owner enables branch protection and CODEOWNERS.
  3. Rewrite runbook step 6 as "agent opens publish PR, owner merges" and add the studio re-login note.
  4. Rollback: reattach the domain to the Pages project. It still serves the last old build.
- **Test scenarios:** Test expectation: none -- operational change, verified by the checks below.
- **Verification:**
  - `curl -I` on the show domain shows the Worker response.
  - AE3 and AE4 hold in production.
  - The Pages project receives no new deployments.
  - The runbook no longer mentions hand-editing HTML.

---

## Verification Contract

| Gate | Command (scripts defined in U1, U6, U9) | Proves |
|---|---|---|
| Types and content | `npm run check` (`astro check`) | Schema and types |
| Build | `npm run build` | Static output in `dist/` |
| Unit | `npm test` (Vitest: episodes, rss, redirects, verified-date) | R4, R9, R12, R18 |
| HTML | `npx html-validate "dist/**/*.html"` | Valid markup |
| Links | `lychee --offline dist` in CI; external in scheduled | R17 |
| Feed | `xmllint --noout dist/rss.xml` | R9 |
| Browser | `npx playwright test` with axe | R1, R6, R7, R8, accessibility |
| Budgets | `npx lhci autorun` | Success Criteria |
| MCP | `npm --prefix mcp test` | R20-R23 |

All gates run in `ci.yml` on every PR and gate `deploy.yml`.

---

## Definition of Done

- Every unit's Verification holds, and AE1-AE6 pass.
- Production serves from the `show` Worker, and the deck is only reachable through Access.
- `main` is protected, and the last merged PR went through CI and a preview.
- The root `index.html`, `styles.css`, and any experimental or abandoned code are removed from the diff.
- `docs/publish-runbook.md` describes the PR-based publish path.
- No secret value appears in the repo, workflow logs, or PR bodies.
