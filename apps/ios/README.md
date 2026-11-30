# tallyline-ios

Native Tallyline client for iPhone and iPad — SwiftUI, SwiftPM package plus an
`xcodegen` shipping target, mirroring the `kate-ios` layout.

## Deployment floor

iOS 18. `Package.swift`, `project.yml` and `scripts/xtool-testflight.sh` must agree, and a source test (`SourceLintTests`) and the xtool script both fail if they do not. iOS 26 features (the tab bar's minimize-on-scroll, the bottom accessory) sit behind `#available(iOS 26, *)` with the iOS 18 behaviour as the fallback.

## Shipped builds and extensions

A build uploaded by `.github/workflows/ios-release.yml` (the supported path) carries the widget and share extensions. A build from `scripts/xtool-testflight.sh` does not: it has no widgets, no share sheet and an empty App Group container.

## UI rules (checked in CI)

`SourceLintTests` fails on custom glass (`glassEffect`, materials) outside `Shell/`, raw animation curves outside `TallylineDesign/Motion.swift`, every spring or bounce (Motion.swift included), and system or literal colours outside `Theme.swift`. Motion goes through `MotionToken`; colour through `Theme`.

It also fails on `buttonStyle(` outside `TallylineDesign/Kit/` (older files keep a per-file ceiling that only goes down; U12 migrates them), on `Font.custom` outside `Kit/TLFont.swift`, and on app-only API inside the kit, because the kit is compiled into the widget.

## Tabs and the Follow screen

Tabs are Following, Issues, Review and Search (Command-1 to Command-4). Settings opens from the profile button in every toolbar. Following replaces Home, Now and Projects: it lists projects with live and waiting run counts (`GET /portfolio`, ordered waiting first, then live). A project row opens its Follow screen, and Roadmap opens from that screen's header or its Roadmap phase panel. Pushes and widget links that used to open Now, Projects or Roadmap open Following.

Follow (`Sources/tallyline_ios/Follow`) is hairline sections in DESIGN.md order: Needs input, Runs, Plans, Pull requests, Roadmap phase, Versions. Selecting a run, unit or pull request pushes its detail on iPhone and iPad (a `NavigationStack`; the selection value is `FollowSelection`, formatted like the web `sel`). All grouping, ordering, labels and offline logic is `TallylineCore/FollowFeed.swift`, pure Foundation and tested on Linux (`FollowFeedTests`).

Each panel loads on its own. The core read (`/follow`) feeds Needs input, Runs, Plans, Pull requests and Roadmap phase; CI and Versions come from their own endpoints, so a GitHub failure never blanks the rest. The last successful read of each project is kept as a snapshot (`FollowSnapshotStore`, one JSON file per workspace and project). Offline, Follow renders that snapshot marked "Offline, as of <time>", CI and Versions read Offline, and nothing is writable. A failed refetch with the server reachable keeps the rows and shows "Couldn't refresh. Showing data from <time>." with Retry. The phone has no session timeline or answer flow yet: the run detail shows the question and links to the issue, and says answers go through the web app.

Fixture mode serves the Follow data variants with `-TallylineFixtureFollow <name>`: `busy` (every state), `empty`, `error`, `offline` and `stale` (the first read is served, later reads fail). Without it the contract fixtures (`follow_*.json`) answer. In fixture mode the Follow clock is fixed (`FixtureMode.referenceDate`) so relative ages and the 24 hour window do not drift.

## Control kit, fonts and fixture mode

- `Sources/TallylineDesign/Kit` is the SwiftUI control kit (`TLButton` and the `TL*ButtonStyle`s, `TLIconButton`, `TLField`, `TLRow`, `TLSection`, `TLMenu`, `TLToggleStyle`, `TLPicker`, `TLSkeleton`, `TLEmptyState`, `TLErrorState`). Text is `.font(.tl(style))`; colour is `Theme`; motion is `MotionToken`. See DESIGN.md "Control Kit".
- `Resources/Fonts` holds Atkinson Hyperlegible Next and Commit Mono (OFL, licence texts beside them; see its README). Fonts are listed in `Info.plist` and the widget `Info.plist` (`UIAppFonts`), `project.yml` (app and widget) and `xtool.yml`; `FontRegistrationTests` keeps those in agreement.
- Fixture mode (Debug builds only): launch with `-TallylineFixtureMode` for a signed-in stub session that answers every API call from `Tests/TallylineCoreTests/Fixtures/*.json` (copied into the Debug app by a build phase). Writes are refused with 403. Add `-TallylineFixtureScreen kit-gallery` to open the kit gallery. `FixtureRoutes` (TallylineCore) maps requests to fixtures.

## Layout

- `Sources/TallylineCore` — pure-Foundation API client, pairing/auth, models.
  Builds and tests on Linux: `TALLYLINE_CORE_ONLY=1 swift test`.
- `Sources/TallylineDesign` — Silver Lining tokens and shared SwiftUI (iOS only).
- `Sources/tallyline_ios` — the app target (`@main` lives here).
- `AppTarget` — the few sources compiled in the Xcode app target itself: the
  anchor file and App Intents (Xcode only extracts intent metadata there).
  Everything else ships from the package.
- `project.yml` — `xcodegen generate` produces `Tallyline.xcodeproj` (not committed).
- `scripts/ci-testflight.sh` — archive, export, dSYM keep, upload (macOS only,
  run by `.github/workflows/ios-release.yml`, or by hand on any Mac).
- `scripts/xcode-plist.sh` — writes `build/Info.xcode.plist` with build-setting
  variables before every xcodebuild.

## Auth

**Cloud:** Sign in with Apple on the first screen posts Apple's identity token
to `POST /v1/auth/apple` on `https://api.tallyline.app` and receives the same
`tly_pat_` device credential pairing uses (Keychain).

**Self-host / pairing:** expand “Self-hosted or pairing code”, set the server
URL, then paste or scan a `tlpair_…` from Settings → Devices (`POST
/v1/auth/pair/redeem`).

OAuth access tokens are audience-bound to `/mcp` and cannot call `/v1`, so
there is no in-app browser OAuth flow.

## Offline

Reads come from a local issue cache first, then a delta sync (`updatedSince`) merges changes. Every write (new issue, edit, comment) goes through the outbox in `TallylineCore/Outbox.swift`:

- Each entry's id is its `Idempotency-Key`, so a replay after a lost response applies once.
- Writes to the same issue send strictly in order; other issues are not held up.
- Network errors, 409, 429 and 5xx retry from 1 s, doubling to 5 minutes, up to 8 tries. Then the entry parks.
- Any other 4xx (for example editing an issue cancelled elsewhere) parks at once with the server's reason. The server's state wins.
- Parked entries wait in Settings > Outbox for Retry or Discard. Sign-out wipes the queue and the cache.

Both are JSON files written atomically under Application Support. The plan named SwiftData; a JSON file keeps the logic testable on Linux and needs no migrations at this size.

## Push

`TallylineCore/Push.swift` holds the registration flow and preferences (tested on Linux). `tallyline_ios/PushViews.swift` holds the app delegate, permission prompt and Settings > Notifications. The flow and privacy model are in [docs/push.md](../../docs/push.md). `App.entitlements` carries `aps-environment`, so the App ID needs the Push Notifications capability.

## Settings capabilities

A row exists only when its backing does; otherwise it is absent, not disabled.

| Row | Shown when | Core logic |
|---|---|---|
| Workspace | the person belongs to more than one live workspace | `Workspaces.swift` (`WorkspaceSwitcher`, `CredentialShelf`) |
| Send a test notification | server reports push on and `canTest` | `PushConfig.offersTest` |
| Send TestFlight feedback | the build carries a `sandboxReceipt` | `BuildChannel` |
| App icon | `CFBundleAlternateIcons` declares icons (none ship yet; hidden) | `AlternateIcons` |

A device credential is bound to one workspace on the server, so the phone keeps one credential per paired workspace (Keychain, one account each) and a switch swaps them. Each workspace has its own issue cache file, and the outbox only replays entries whose workspace is the active one; entries for another workspace wait for it. Pair another workspace from Settings > Workspace.

## Widgets

`Extensions/Widgets` is a WidgetKit extension with three widgets: My issues, Needs your review, and Cycle progress, in Home Screen and Lock Screen sizes. The app writes `WidgetSnapshot` (built in `TallylineCore/WidgetSnapshot.swift`, tested on Linux) to the App Group `group.app.tallyline.ios` on launch and when it goes to the background. The widget only reads that file; it never calls the network. Lock Screen sizes show counts only, never titles. Taps open `tallyline://open/issues` or `tallyline://open/review`.

The App Group must be registered and added to both App IDs (`app.tallyline.ios`, `app.tallyline.ios.widgets`) before a signed build installs. The xtool sideload path builds the app without extensions.

## Share sheet

`Extensions/Share` adds Tallyline to other apps' share menus. It takes a link or text, prefills a title and notes (`TallylineCore/Share.swift`), and files a triage issue to the team last used. Online, it sends at once. Offline, it writes the issue to `share-inbox/` in the App Group; the app moves it into its outbox with the same id (the idempotency key) when it next opens, so nothing is filed twice.

The device credential lives in the App Group keychain access group so the extension can read it. Older installs move their credential into the group on first launch. Images are not accepted: the API has no attachments yet.

## Shortcuts

`AppTarget/Intents.swift` adds three App Shortcuts: Create issue, Open issues, and Open issue by key (`eng 12` works; parsing is `TallylineCore/IssueKey.swift`). Create issue goes through the outbox, so it works offline, and files to the team last used in the app (`TeamMemory`). Siri voice phrases come with App Shortcuts but are not tuned yet. The xtool sideload path builds without them.

## Accessibility

- VoiceOver reads each issue row as one sentence (`IssueSpeech` in TallylineCore): key, title, state, then priority, agent and repeat count. The issue list has "Urgent and high", "In review", "Agent work" and "Blocked" rotors. A rotor with no entries is not added.

Links: "Copy link" (issue context menu and detail menu) copies the API's `url` field exactly and is hidden when the server sends none (`IssueLink`, TallylineCore). `https://<web origin>/issues/<KEY>` opens that issue in the app (`IssueLink.key(fromUniversalLink:)`); a key that no longer resolves shows a not-found state. iOS only hands these links to the app once the associated-domains entitlement and the web origin's association file exist (owner step, not in `project.yml` yet), so the routing is dark until then. Moving an issue to another team writes through the outbox as a `teamId` patch; the team pill shows when the server sends `teamId` and the workspace has more than one team.
- Text uses Dynamic Type styles only; the agent glint scales with it, and row titles get more lines at accessibility sizes.
- `ContrastTests` checks the generated tokens against the DESIGN.md floors in light, dark and high-contrast dark (4.5:1 text, 3:1 glyphs).
- The only ambient animation is the opacity pulse on skeletons, loading labels and the live glint; it is static under Reduce Motion or the app's own switch. Haptics fire only for a finished create or review, or a failed review.
- CI runs Xcode's accessibility audit on the sign-in screen, at default and the largest text size.
- Strings are SwiftUI literals and `SWIFT_EMIT_LOC_STRINGS` is on, so a string catalog can be added without code changes. English only ships.

## Wire contract

`Tests/TallylineCoreTests/Fixtures/*.json` are real responses captured from the API routes by `apps/api/src/routes/ios-contract.test.ts`. That test fails when a route's shape drifts from its fixture; the Swift `ContractFixtureTests` decode every fixture on Linux. After an intended API change, refresh them:

```sh
IOS_FIXTURES=write pnpm --filter @tallyline/api exec vitest run src/routes/ios-contract.test.ts
```

## Building

Shipping builds run in GitHub Actions on a macOS runner (`.github/workflows/ios-release.yml`,
Xcode + `xcodegen` + an App Store Connect API key held as repository secrets).
Every pull request that touches `apps/ios` is compiled and tested by
`.github/workflows/ios.yml`. `xtool` on a Linux machine stays the inner-loop
install to a registered phone. See the S5 stage in
`docs/plans/2026-10-28-0200-feat-ios-client-agent-providers-cli-plan.md`.

## RELEASING

Tag `ios-vX.Y.Z` and push it: `git tag ios-v1.2.3 && git push origin ios-v1.2.3`. The
`ios-release` workflow takes the version from the tag, uses `run_number + 100` as the build
number, uploads to TestFlight and creates a GitHub release. Details in `docs/releasing.md`.

**Backup runner.** The release job runs on the self-hosted `promax` Mac runner. To use a GitHub-hosted runner instead
(for example when that Mac is offline), set the repo variable, and delete it to go back:

```sh
gh variable set IOS_RUNNER -R duketopceo/tallyline --body '"macos-26"'
gh variable delete IOS_RUNNER -R duketopceo/tallyline
```

The release job waits for approval of the `testflight` environment, which also holds `KC_PASSWORD` (the login keychain password of the self-hosted runner Mac). It never runs on pull requests.
