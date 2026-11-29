# Design v1 mock screens

Reviewed mocks of the Design v1 contract (`DESIGN.md`, `1.0.0-rc.1`), rendered by the real web app from typed fixtures. They use the real token CSS and markup shaped like the planned control kit, so they cannot promise anything the tokens cannot deliver. U5 replaces the mock markup with real kit components, and U13 deletes the route.

## Screens

| Slug | Shows |
|---|---|
| `overview` | Workspace overview: projects with waiting and live run counts |
| `follow` | Project Follow, desktop master-detail with a pinned run that needs input |
| `follow-detail` | The pushed run detail used below 480 px |
| `follow-loading` | Every panel as a skeleton matching its final rows |
| `follow-empty` | Every panel empty, with its message and call to action |
| `follow-error` | Stale banner with rows kept; Versions fails on its own; one PR shows CI error |
| `follow-error-core` | The core read failed; each panel shows the reason and Retry; Versions still loads |
| `follow-ci-permission` | Every PR shows "CI unavailable, permission" |
| `follow-no-repo` | No repo bound: one "Bind a repo" panel replaces CI and Versions |
| `issues`, `issue-detail`, `board`, `roadmap`, `settings` | The existing work surfaces in the v1 shell |

## Files

`<slug>-<width>-<theme>.png`, width `1440` (1440x900) or `390` (390x844), theme `dark` or `light`.

## Regenerate

```sh
pnpm --filter @tallyline/web exec next dev -p 3100
node tools/e2e/scripts/shoot-mocks.mjs            # signs in through /api/login (seeded stack)
SHOOT_NO_API=1 node tools/e2e/scripts/shoot-mocks.mjs   # no API: placeholder session cookie
```

The routes live under `apps/web/app/(design)/design/mocks`. The `(design)` layout calls `notFound()` when `NODE_ENV` is `production`, so a production build returns 404 for the index and every screen. Fixtures are in `apps/web/lib/design-fixtures.ts`; every name, repo and host is invented, and each fixture parses with the schemas in `packages/types/src/follow.ts`.

## iOS mapping

The iOS mocks are the 390-wide renders. U11 captures real simulator screenshots. The SwiftUI mapping:

| Web mock | SwiftUI |
|---|---|
| Sidebar Following section | Following tab root (workspace overview) |
| Follow master column | `List` of hairline sections, 44 pt rows |
| Follow detail pane | Pushed `NavigationStack` destination |
| `StatusBadge` | Status label with dot, always with text |
| Glint | Static four-point glyph, 12/16/20 pt |
