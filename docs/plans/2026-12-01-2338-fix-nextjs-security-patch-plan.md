---
title: Next.js 16.4.6 Security Patch - Plan
type: fix
date: 2026-12-01
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# Next.js 16.4.6 Security Patch - Plan

## Goal Capsule

- Objective: Tallyline web users and self-hosters run a Next.js build with no known published advisory, and every existing quality gate stays green.
- Means: patch-level bump of `next` in `apps/web` from the locked 16.4.2 to 16.4.6, lockfile regenerated with pnpm (KTD1, KTD2).
- Authority: this plan, then `DESIGN.md` and the CI gates in `.github/workflows/check.yml`.
- Stop conditions: stop before any major bump. Stop if any gate fails in a way that would need a budget raise or an exception list (Key Decision "No budget raises and no exception lists"). Stop if the pnpm resolve forces upgrades of unrelated packages that break a gate.
- Execution profile: one unit, one PR, squash-merge after green CI.

## Product Contract

### Summary

Bump `next` to 16.4.6 in `apps/web`. Regenerate `pnpm-lock.yaml`. Prove the bump with the full CI gate set.

### Problem Frame

The dev server warns that the installed Next.js has a security vulnerability. The lockfile pins `next@16.4.2`. Seven medium-severity advisories, published 2026-11-16 to 2026-11-19, affect 16.4.2. All are fixed in 16.4.5 on the 16.x line. Some affect self-hosted deployments, which Tallyline supports.

### Requirements

- R1. The resolved `next` version for `@tallyline/web` is 16.4.6, and the GitHub advisory database lists no advisory for that version.
- R2. The `apps/web/package.json` range excludes every vulnerable 16.x version.
- R3. Every existing gate passes with unchanged thresholds: typecheck, lint, build, `lint:design`, contrast, token parity, unit tests, the Playwright design gate (1440 and 390, light and dark), e2e, and the web bundle budget (750 kB total, 200 kB initial).

### Key Decisions

- **Stay on major 16.** The fix exists on the current major. (session-settled: user-directed — chosen over 16.5 rc/canary or a new major: the user forbade a major bump unless the fix exists only there.) Governs R1.
- **No budget raises and no exception lists.** (session-settled: user-directed — chosen over raising the 750 kB budget or re-adding design-gate exceptions: Design v1.0.0 gates are zero-tolerance.) Governs R3.

### Scope Boundaries

- No change to `react` or `react-dom`. They stay at 19.3.0, which satisfies the `next@16.4.6` peer range (`^18.2.0 || ^19.0.0`).
- No `eslint-config-next` or direct `@next/*` changes. The repo has none. `@next/env` and `@next/swc-*` are exact dependencies of `next` and move with it.
- No unrelated dependency upgrades, and no `next.config.ts` change.

### Sources

| Advisory | CVE | Summary | Affected 16.x | Fixed |
|---|---|---|---|---|
| GHSA-f3mh-rxg3-f5g2 | CVE-2026-119346 | HttpOnly cookie exposure through internal header on Edge routes | 16.0.0 to 16.4.4 | 16.4.5 |
| GHSA-7qx7-33qx-rqx2 | CVE-2026-119347 | SVG rejection bypass in image optimization | 16.0.0 to 16.4.4 | 16.4.5 |
| GHSA-pc58-hwjq-p385 | CVE-2026-119348 | Cross-client response injection in self-hosted apps forwarding fetched responses | 16.0.0 to 16.4.4 | 16.4.5 |
| GHSA-rhh4-g77r-r9qj | CVE-2026-119349 | Cross-user cache disclosure in `use cache` with binary arguments | 16.0.0 to 16.4.4 | 16.4.5 |
| GHSA-vvgp-ww4w-46vf | CVE-2026-119350 | Fallback shell cache poisoning in Cache Components | 16.4.0 to 16.4.4 | 16.4.5 |
| GHSA-vc7v-qv4w-wrv8 | CVE-2026-119351 | Cache leak across root params in nested `use cache` | 16.2.0 to 16.4.4 | 16.4.5 |
| GHSA-mfr8-8qww-v76h | CVE-2026-119790 | Disclosure across root params via `unstable_cache()` | 16.3.0 to 16.4.4 | 16.4.5 |

Source: GitHub advisory API (`/advisories?ecosystem=npm&affects=next@16.4.2`), queried 2026-12-01. The same query for `next@16.4.6` returns zero. npm `latest` dist-tag is 16.4.6.

## Planning Contract

### Key Technical Decisions

- KTD1. Target 16.4.6, the latest stable patch, not the minimum fix 16.4.5. It is the `latest` dist-tag and has no advisories. Governs R1.
- KTD2. Raise the `apps/web/package.json` floor from `^16.4.1` to `^16.4.6` and regenerate the lockfile with pnpm 10.20.0 (the repo `packageManager`). (session-settled: user-directed — chosen over a lockfile-only refresh that keeps `^16.4.1`: the floor stops a fresh resolve from landing on a vulnerable version.) Governs R2.
- KTD3. Update only `next` in the resolve (a filtered `pnpm update` or `add` on `@tallyline/web`), so the lockfile diff stays limited to `next`, `@next/env`, `@next/swc-*`, and any transitive pins `next@16.4.6` itself changes. Governs R1, R3.

### Assumptions

- A patch release inside 16.4.x carries no breaking API change. The design gate and e2e suite are the proof.
- Transitive pins that `next@16.4.6` changes (for example `postcss`, `@swc/helpers`) are acceptable when every gate stays green.

## Implementation Units

### U1. Bump next to 16.4.6 and regenerate the lockfile

**Goal:** `@tallyline/web` resolves `next@16.4.6` with a minimal lockfile diff.

**Requirements:** R1, R2, R3. Implements KTD1, KTD2, KTD3.

**Dependencies:** none.

**Files:**
- `apps/web/package.json`
- `pnpm-lock.yaml`

**Approach:**
1. Set the `next` range to `^16.4.6` and resolve it with pnpm, filtered to `@tallyline/web`.
2. Inspect the lockfile diff. Revert churn in packages that `next` does not pull in.
3. Run the Verification Contract gates locally where the environment allows. CI runs the full set.
4. Restore `apps/web/next-env.d.ts` after local builds or dev runs. Next rewrites this tracked file, and it is not part of this change.

**Execution note:** This is a packaging change. Prove it with the build, the gates, and the self-host image smoke check in the Verification Contract, not new unit tests.

**Test scenarios:** Test expectation: none -- dependency bump with no behavior change. The existing unit, e2e, and design-gate suites are the regression proof.

**Verification:**
- `pnpm why next` in `apps/web` shows 16.4.6 only.
- The advisory query for the resolved version returns zero.
- The lockfile diff touches only `next`-owned entries.

## Verification Contract

Run from the repo root unless noted. These mirror `.github/workflows/check.yml`.

- `pnpm install --frozen-lockfile` succeeds.
- `pnpm turbo run typecheck lint` passes.
- `pnpm turbo run build` passes.
- `pnpm lint:design`, `pnpm test:contrast`, `pnpm test:token-parity` pass.
- `pnpm turbo run test --filter='!@tallyline/e2e' --concurrency=1` passes (needs a non-default Postgres `DATABASE_URL`; CI provides it).
- `node scripts/bundle-budget.mjs` in `tools/e2e` passes with the total at or below 750 kB and the initial at or below 200 kB. Record the before and after totals.
- `pnpm test:e2e` in `tools/e2e` passes, design gate first at zero tolerance.
- Self-host image smoke check, when Docker is available locally: build `apps/web/Dockerfile`, start the container, and confirm `/` responds and the image's `next` is 16.4.6. The PR gates do not build this image; `publish.yml` builds it only after merge. If Docker is unavailable, record the gap in the PR.
- The `check.yml` CI run on the PR is green.

## Definition of Done

- R1 to R3 hold.
- No budget value, design-gate tolerance, or exception list changed.
- The diff contains only `apps/web/package.json`, `pnpm-lock.yaml`, and this plan. Build-generated churn such as `apps/web/next-env.d.ts` is restored, not committed.
- Before and after bundle totals are recorded in the PR description.
- No experimental or abandoned changes remain in the diff.
