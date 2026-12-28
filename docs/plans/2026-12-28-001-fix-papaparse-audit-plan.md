---
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
execution: code
product_contract_source: ce-plan-bootstrap
type: fix
created: 2026-12-28
---

# fix: Patch papaparse DoS advisory so dependency audit passes

## Summary

The `check` workflow's `dependency audit` job fails on any branch built on current main because `apps/api` resolves `papaparse` to 5.7.0. GHSA-2m3w-6mh6-8j3w (quadratic-time quoted CSV parsing, high) is fixed in 5.7.1. Bump the dependency to 5.7.2 and update the lockfile.

## Problem Frame

`pnpm audit --prod --audit-level=high` exits non-zero on main's dependency graph. CI run on PR #363 and the Dependabot branch both failed at this job. The CSV import path in `apps/api/src/services/import.ts` is the only consumer.

## Requirements

- R1: `papaparse` resolves to >=5.7.1 in `apps/api` and the lockfile.
- R2: `pnpm audit --prod --audit-level=high` exits 0.
- R3: No unrelated lockfile churn; API typecheck and tests still pass.

## Key Technical Decisions

- KTD1: Bump to 5.7.2 (latest 5.x) rather than pinning 5.7.1. Package.json already used `^5.7.0`; widening the floor to `^5.7.2` keeps installs patched.
- KTD2: Hand-edit the lockfile for papaparse only. Running `pnpm update` also refreshed unrelated packages (`@rolldown/pluginutils`), which is scope creep.

## Implementation Units

### U1. Bump papaparse and lockfile

**Goal:** Resolve papaparse to 5.7.2 across the API package and lockfile.
**Requirements:** R1, R3
**Dependencies:** none
**Files:** `apps/api/package.json`, `pnpm-lock.yaml`
**Approach:** Update the dependency specifier, importer entry, package entry, and snapshot key for papaparse only. Confirm frozen-lockfile install accepts it.
**Test scenarios:** Test expectation: none -- dependency version change with no behavior change; verified by audit, typecheck, and existing API tests.
**Verification:** Frozen-lockfile install succeeds; lockfile diff touches only papaparse entries.

### U2. Verify audit, typecheck, and tests

**Goal:** Prove the audit gate is green and no regressions were introduced.
**Requirements:** R2, R3
**Dependencies:** U1
**Files:** `apps/api/src/services/import.ts` (read-only consumer check)
**Approach:** Run the prod high-severity audit, API typecheck, and API tests.
**Test scenarios:**
- Audit reports zero high/critical production advisories.
- Existing API test suite passes against the test database.
**Verification:** Audit exits 0; turbo typecheck and test for `@tallyline/api` succeed.

## Verification Contract

- `pnpm audit --prod --audit-level=high` exits 0
- `pnpm turbo run typecheck --filter=@tallyline/api` succeeds
- `pnpm turbo run test --filter=@tallyline/api` succeeds (requires `DATABASE_URL`)

## Definition of Done

- PR open with the bump; `check` workflow green.
