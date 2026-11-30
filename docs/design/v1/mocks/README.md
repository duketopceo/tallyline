# Design v1 mock screens (historical record)

These PNGs are the reviewed mocks of the Design v1 contract (`DESIGN.md`, `1.0.0-rc.1`). They were rendered by the web app from typed fixtures, using the real token CSS and markup shaped like the planned control kit. They are kept as a record of what was reviewed and approved. They are no longer regenerated.

The mock routes (the `(design)` route group), `apps/web/lib/design-fixtures.ts` and `tools/e2e/scripts/shoot-mocks.mjs` were removed in U13. The live screens are now checked by the design gate (`tools/e2e/tests/design-gate.spec.ts`, screen list in `tools/e2e/lib/screens.ts`) and the iOS `DesignGateTests`; `tools/e2e/scripts/shoot.mjs` captures the real screens. Do not treat these PNGs as the current UI.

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

## iOS mapping

The iOS mocks are the 390-wide renders; U11 shipped the real SwiftUI screens. The mapping the mocks were reviewed against:

| Web mock | SwiftUI |
|---|---|
| Sidebar Following section | Following tab root (workspace overview) |
| Follow master column | `List` of hairline sections, 44 pt rows |
| Follow detail pane | Pushed `NavigationStack` destination |
| `StatusBadge` | Status label with dot, always with text |
| Glint | Static four-point glyph, 12/16/20 pt |
