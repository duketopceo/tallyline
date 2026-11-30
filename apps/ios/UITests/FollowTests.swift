import XCTest

/// The Follow screen in fixture mode (U11, R1 to R5, R14, R15, R20, AE5): open a
/// project from the Following tab, see the pinned waiting run, push its detail,
/// and see the empty, error, stale and offline states. Every screen runs the
/// accessibility audit at the default and the largest text size and attaches a
/// screenshot. Contrast is excluded as in the other gates: `ContrastTests`
/// covers the tokens.
final class FollowTests: TallylineUITestCase {
    override class var launchesAtSetUp: Bool { false }

    private static var projectRow: NSPredicate { NSPredicate(format: "label BEGINSWITH 'Project tlysentinelios'") }
    private static let auditTypes: XCUIAccessibilityAuditType = [.dynamicType, .sufficientElementDescription, .hitRegion, .textClipped]
    private static let largeTextAuditTypes: XCUIAccessibilityAuditType = [.sufficientElementDescription, .textClipped]
    private static let xxxl = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    // MARK: Helpers

    @MainActor
    private func openFollow(_ variant: String? = nil, extra: [String] = []) {
        launchFixtureMode(extraArguments: (variant.map { ["-TallylineFixtureFollow", $0] } ?? []) + extra)
        XCTAssertTrue(app.tabBars.firstMatch.waitForExistence(timeout: 20), "The shell must open signed in from fixtures")
        let row = app.buttons.matching(Self.projectRow).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20), "The Following tab must list the fixture project")
        row.tap()
        XCTAssertTrue(screen.waitForExistence(timeout: 20), "The Follow screen did not open")
    }

    private var screen: XCUIElement { app.descendants(matching: .any)["follow-screen"] }

    @MainActor
    private func attach(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @MainActor
    private func audit(_ types: XCUIAccessibilityAuditType, _ what: String) throws {
        try app.performAccessibilityAudit(for: types) { issue in
            print("follow audit \(what): \(issue.compactDescription) on \(issue.element?.debugDescription ?? "no element")")
            return false
        }
    }

    @MainActor
    private func waitForSettled() {
        // CI and versions load on their own endpoints; the first PR row names its CI state
        XCTAssertTrue(app.staticTexts["Failing"].waitForExistence(timeout: 20) || app.staticTexts["Passing"].waitForExistence(timeout: 5), "CI never settled")
    }

    // MARK: Following tab (R2)

    @MainActor
    func testFollowingTabListsProjectsWithLiveAndWaitingCounts() {
        launchFixtureMode()
        let row = app.buttons.matching(Self.projectRow).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20))
        XCTAssertTrue(row.label.contains("1 waiting for input"), row.label)
        XCTAssertTrue(row.label.contains("2 live"), row.label)
        XCTAssertTrue(app.navigationBars["Following"].exists)
    }

    @MainActor
    func testTabsAreFollowingIssuesReviewSearch() {
        launchFixtureMode()
        let bar = app.tabBars.firstMatch
        XCTAssertTrue(bar.waitForExistence(timeout: 20))
        for title in ["Following", "Issues", "Review", "Search"] { XCTAssertTrue(bar.buttons[title].exists, "missing the \(title) tab") }
        for gone in ["Home", "Now", "Projects"] { XCTAssertFalse(bar.buttons[gone].exists, "\(gone) was replaced by Following") }
    }

    @MainActor
    func testSettingsOpensFromTheProfileButton() {
        launchFixtureMode()
        let profile = app.navigationBars.buttons["Settings"].firstMatch
        XCTAssertTrue(profile.waitForExistence(timeout: 20))
        profile.tap()
        XCTAssertTrue(app.navigationBars["Settings"].waitForExistence(timeout: 10) || app.staticTexts["Settings"].waitForExistence(timeout: 5))
    }

    // MARK: Pinned run and detail (R4)

    @MainActor
    func testOpenProjectShowsThePinnedWaitingRunAndOpensItsDetail() throws {
        openFollow()
        let block = app.descendants(matching: .any)["follow-needs-input"]
        XCTAssertTrue(block.waitForExistence(timeout: 20), "A run waiting for input is pinned at the top")
        XCTAssertTrue(app.staticTexts["Keep failed rows for 7 or 30 days?"].exists)
        XCTAssertTrue(app.staticTexts["Needs input"].exists)
        attach("follow-pinned")
        app.buttons["Open"].firstMatch.tap()
        let detail = app.descendants(matching: .any)["follow-run-detail"]
        XCTAssertTrue(detail.waitForExistence(timeout: 10), "The run detail is pushed")
        XCTAssertTrue(app.staticTexts["follow-run-question"].waitForExistence(timeout: 5) || app.staticTexts["Keep failed rows for 7 or 30 days?"].exists)
        try audit(Self.auditTypes, "run detail")
        attach("follow-run-detail")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        XCTAssertTrue(screen.waitForExistence(timeout: 10), "Back returns to the Follow list")
    }

    @MainActor
    func testRunDetailAtTheLargestTextSize() throws {
        openFollow(extra: Self.xxxl)
        XCTAssertTrue(app.descendants(matching: .any)["follow-needs-input"].waitForExistence(timeout: 20))
        app.buttons["Open"].firstMatch.tap()
        XCTAssertTrue(app.descendants(matching: .any)["follow-run-detail"].waitForExistence(timeout: 10))
        try audit(Self.largeTextAuditTypes, "run detail at XXXL")
    }

    @MainActor
    func testUnitAndPullRequestDetailsPush() throws {
        openFollow("busy")
        waitForSettled()
        // a unit: scroll to the plans and open one
        let unit = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'U2 CSV writer'")).firstMatch
        for _ in 0..<6 where !unit.isHittable { app.swipeUp() }
        XCTAssertTrue(unit.waitForExistence(timeout: 10))
        unit.tap()
        XCTAssertTrue(app.descendants(matching: .any)["follow-unit-detail"].waitForExistence(timeout: 10))
        app.swipeDown()  // scrolling the list minimised the tab bar and its pulse accessory; expand it before the audit
        try audit(Self.auditTypes, "unit detail")
        app.navigationBars.buttons.element(boundBy: 0).tap()
        // a pull request
        let pr = app.buttons.matching(NSPredicate(format: "label BEGINSWITH '#118'")).firstMatch
        for _ in 0..<6 where !pr.isHittable { app.swipeUp() }
        XCTAssertTrue(pr.waitForExistence(timeout: 10))
        pr.tap()
        XCTAssertTrue(app.descendants(matching: .any)["follow-pr-detail"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Open on GitHub"].exists)
        app.swipeDown()
        try audit(Self.auditTypes, "pull request detail")
    }

    // MARK: Full screen, audits and screenshots (R15, R20)

    @MainActor
    func testBusyFollowScreenPassesTheAuditAtDefaultAndLargestSize() throws {
        openFollow("busy")
        waitForSettled()
        XCTAssertTrue(app.staticTexts["Runs outside a plan"].waitForExistence(timeout: 10) || app.staticTexts["Runs"].exists)
        try audit(Self.auditTypes, "follow default")
        launchFixtureMode(extraArguments: ["-TallylineFixtureFollow", "busy"] + Self.xxxl)
        let row = app.buttons.matching(Self.projectRow).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20))
        row.tap()
        XCTAssertTrue(screen.waitForExistence(timeout: 20))
        try audit(Self.largeTextAuditTypes, "follow XXXL")
    }

    @MainActor
    func testEveryButtonInTheFollowScreenHasA44PointHitRegion() {
        openFollow("busy")
        waitForSettled()
        var checked = 0
        for _ in 0..<4 {
            for button in app.scrollViews.firstMatch.buttons.allElementsBoundByIndex where button.exists && button.isHittable {
                let frame = button.frame
                XCTAssertGreaterThanOrEqual(frame.height, 43.5, "\(button.label) is \(frame.height) pt tall")
                XCTAssertGreaterThanOrEqual(frame.width, 43.5, "\(button.label) is \(frame.width) pt wide")
                checked += 1
            }
            app.swipeUp()
        }
        XCTAssertGreaterThan(checked, 5, "The check must see the rows and buttons")
    }

    @MainActor
    func testFollowScreenshotsInLightAndDark() {
        addTeardownBlock { XCUIDevice.shared.appearance = .light }
        for (name, appearance) in [("light", XCUIDevice.Appearance.light), ("dark", XCUIDevice.Appearance.dark)] {
            XCUIDevice.shared.appearance = appearance
            openFollow("busy")
            waitForSettled()
            attach("follow-\(name)")
            for _ in 0..<2 { app.swipeUp() }
            attach("follow-\(name)-lower")
        }
        XCUIDevice.shared.appearance = .light
    }

    // MARK: Roadmap from the header

    @MainActor
    func testRoadmapOpensFromTheProjectHeader() {
        openFollow("busy")
        let roadmap = app.buttons["Roadmap"].firstMatch
        XCTAssertTrue(roadmap.waitForExistence(timeout: 10))
        roadmap.tap()
        XCTAssertTrue(app.navigationBars["Roadmap"].waitForExistence(timeout: 10))
    }

    // MARK: Empty, error, stale, offline (R5, AE5)

    @MainActor
    func testEmptyFixtureShowsEmptyStates() throws {
        openFollow("empty")
        let empty = app.descendants(matching: .any)["tl-empty-state"].firstMatch
        XCTAssertTrue(empty.waitForExistence(timeout: 20), "Empty panels use TLEmptyState")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'No agent runs on this project in the last 24 hours'")).firstMatch.exists)
        XCTAssertFalse(app.descendants(matching: .any)["follow-needs-input"].exists, "Needs input is not shown when empty")
        XCTAssertFalse(app.descendants(matching: .any)["tl-error-state"].exists)
        try audit(Self.auditTypes, "follow empty")
        attach("follow-empty")
    }

    @MainActor
    func testErrorFixtureShowsAnErrorWithRetry() throws {
        openFollow("error")
        let error = app.descendants(matching: .any)["tl-error-state"].firstMatch
        XCTAssertTrue(error.waitForExistence(timeout: 20), "A failed core read shows TLErrorState")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'The server could not read this project'")).firstMatch.exists, "The reason is in plain words")
        let retry = app.buttons["Retry"].firstMatch
        XCTAssertTrue(retry.exists)
        retry.tap()
        XCTAssertTrue(error.waitForExistence(timeout: 20), "Retry reads again and, still failing, keeps the error")
        try audit(Self.auditTypes, "follow error")
        attach("follow-error")
    }

    @MainActor
    func testAFailedRefetchKeepsTheRowsAndShowsAStaleBanner() throws {
        openFollow("stale")
        waitForSettled()
        app.buttons["Refresh"].firstMatch.tap()
        let banner = app.descendants(matching: .any)["follow-stale-banner"]
        XCTAssertTrue(banner.waitForExistence(timeout: 20))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH \"Couldn't refresh. Showing data from\"")).firstMatch.exists)
        XCTAssertTrue(app.descendants(matching: .any)["follow-needs-input"].exists, "Rows stay on screen")
        attach("follow-stale")
    }

    @MainActor
    func testOfflineShowsTheLastSnapshotMarkedAsOf() throws {
        openFollow("offline")
        waitForSettled()
        let freshness = app.staticTexts["follow-freshness"]
        XCTAssertTrue(freshness.waitForExistence(timeout: 10))
        XCTAssertTrue(freshness.label.hasPrefix("Updated"), freshness.label)
        app.buttons["Refresh"].firstMatch.tap()
        let offline = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Offline, as of'")).firstMatch
        XCTAssertTrue(offline.waitForExistence(timeout: 20), "Offline renders the snapshot marked as of")
        XCTAssertTrue(app.descendants(matching: .any)["follow-needs-input"].exists, "The snapshot's rows stay")
        XCTAssertTrue(app.staticTexts["Offline"].firstMatch.exists, "CI and versions show an offline state")
        XCTAssertFalse(app.staticTexts["Failing"].exists, "No live CI result while offline")
        attach("follow-offline")
        try audit(Self.auditTypes, "follow offline")
    }
}
