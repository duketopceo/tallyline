import XCTest

/// The iOS design gate (R26, R27): every primary screen opens from fixtures
/// (`-TallylineFixtureMode`), runs the accessibility audit and attaches a
/// screenshot. The audit covers clipped text, Dynamic Type, hit regions and
/// element descriptions. Contrast is excluded on purpose: `ContrastTests`
/// checks the generated tokens against the DESIGN.md floors, and the audit's
/// pixel sampling of redacted skeleton blocks would report placeholder colours
/// instead of the tokens.
///
/// `exceptions` lists audit types that screens known to be unmigrated still
/// fail. The list only shrinks. A screen that fails an audit type it does not
/// list fails the test, and a listed exception that no longer reproduces fails
/// it too, so whoever migrates a screen (U11, U12) must delete its entry.
/// U13 deletes the list.
final class DesignGateTests: TallylineUITestCase {
    override class var launchesAtSetUp: Bool { false }

    struct PrimaryScreen {
        let name: String
        /// The tab bar button that opens it; nil launches a dedicated fixture screen instead.
        let tab: String?
        let fixtureScreen: String
        /// `-TallylineFixtureFollow` variant to launch with, when the screen needs one.
        var follow: String?
        /// Opens the first project from the Following tab, landing on its Follow screen.
        var opensProject = false
    }

    /// The signed-in tabs, the Follow screen in each of its states, and the kit
    /// gallery. U11 migrated Following and Follow onto the kit: neither has an
    /// entry in `exceptions`, and none may be added for them.
    static let screens: [PrimaryScreen] = [
        PrimaryScreen(name: "following", tab: "Following", fixtureScreen: "app"),
        PrimaryScreen(name: "follow", tab: "Following", fixtureScreen: "app", follow: "busy", opensProject: true),
        PrimaryScreen(name: "follow-empty", tab: "Following", fixtureScreen: "app", follow: "empty", opensProject: true),
        PrimaryScreen(name: "follow-error", tab: "Following", fixtureScreen: "app", follow: "error", opensProject: true),
        PrimaryScreen(name: "issues", tab: "Issues", fixtureScreen: "app"),
        PrimaryScreen(name: "review", tab: "Review", fixtureScreen: "app"),
        PrimaryScreen(name: "search", tab: "Search", fixtureScreen: "app"),
        PrimaryScreen(name: "kit-gallery", tab: nil, fixtureScreen: "kit-gallery"),
    ]

    /// Screen name to the audit type names it is known to fail. Shrink only.
    /// U12 moved every screen onto the kit: the list is empty and stays empty.
    static let exceptions: [String: Set<String>] = [:]

    /// The same, for the largest accessibility text size. Shrink only. Empty since U12.
    static let largeTextExceptions: [String: Set<String>] = [:]

    /// The simulator runtime `ios.yml` pins (iOS 26.5). Exceptions are recorded
    /// against it: a newer local runtime can stop raising an audit type that the
    /// pinned one still raises, so "delete the stale exception" is only judged
    /// on the pinned runtime. An unexpected failure fails on every runtime.
    static let pinnedMajorVersion = 26
    static var onPinnedRuntime: Bool {
        ProcessInfo.processInfo.operatingSystemVersion.majorVersion == pinnedMajorVersion
    }

    static let auditTypes: XCUIAccessibilityAuditType = [.dynamicType, .sufficientElementDescription, .hitRegion, .textClipped]
    static let largeTextAuditTypes: XCUIAccessibilityAuditType = [.sufficientElementDescription, .textClipped]

    /// The one system control the gate does not judge: on iOS 26 the system search
    /// field sits in the tab bar's search accessory and clips its own placeholder.
    /// The app supplies only the prompt string; the field, its size and its font
    /// are the system's. Narrow on purpose: clipped text on the search field
    /// element only, never another element or audit type on the Search screen.
    static func isSystemSearchFieldClip(_ issue: XCUIAccessibilityAuditIssue) -> Bool {
        issue.auditType == .textClipped && issue.element?.elementType == .searchField
    }

    static func name(of type: XCUIAccessibilityAuditType) -> String {
        switch type {
        case .dynamicType: "dynamicType"
        case .sufficientElementDescription: "elementDescription"
        case .hitRegion: "hitRegion"
        case .textClipped: "textClipped"
        case .contrast: "contrast"
        default: "other(\(type.rawValue))"
        }
    }

    static func screen(_ name: String) -> PrimaryScreen {
        guard let found = screens.first(where: { $0.name == name }) else { fatalError("No primary screen named \(name)") }
        return found
    }

    // MARK: Screens

    @MainActor func testFollowingGate() throws { try gate(Self.screen("following")) }
    @MainActor func testFollowGate() throws { try gate(Self.screen("follow")) }
    @MainActor func testFollowEmptyGate() throws { try gate(Self.screen("follow-empty")) }
    @MainActor func testFollowErrorGate() throws { try gate(Self.screen("follow-error")) }
    @MainActor func testIssuesGate() throws { try gate(Self.screen("issues")) }
    @MainActor func testReviewGate() throws { try gate(Self.screen("review")) }
    @MainActor func testSearchGate() throws { try gate(Self.screen("search")) }
    @MainActor func testKitGalleryGate() throws { try gate(Self.screen("kit-gallery")) }

    @MainActor
    func testExceptionsReferenceGatedScreens() {
        let gated = Set(Self.screens.map(\.name))
        XCTAssertEqual(gated.count, Self.screens.count, "Screen names must be unique")
        for name in Self.exceptions.keys.sorted() + Self.largeTextExceptions.keys.sorted() {
            XCTAssertTrue(gated.contains(name), "Exception for \(name), which is not a gated screen: delete it")
        }
    }

    /// The largest accessibility text size, every screen: clipped text and
    /// element descriptions only, as in the kit gallery tests.
    @MainActor
    func testPrimaryScreensAtTheLargestTextSize() throws {
        // report every screen's failures in one run, not just the first screen's
        continueAfterFailure = true
        for screen in Self.screens {
            launchFixtureMode(screen: screen.fixtureScreen, extraArguments: Self.xxxlArguments + screen.followArguments)
            try open(screen)
            let allowed = Self.largeTextExceptions[screen.name] ?? []
            var seen: Set<String> = []
            var failed: [String] = []
            try app.performAccessibilityAudit(for: Self.largeTextAuditTypes) { issue in
                let type = Self.name(of: issue.auditType)
                print("design gate large text \(screen.name): \(type): \(issue.compactDescription)")
                if Self.isSystemSearchFieldClip(issue) { return true }
                seen.insert(type)
                if allowed.contains(type) { return true }
                failed.append("\(type): \(issue.compactDescription)")
                return false
            }
            XCTAssertEqual(failed, [], "\(screen.name) at the largest text size fails audit types that are not in largeTextExceptions")
            if Self.onPinnedRuntime {
                XCTAssertEqual(allowed.subtracting(seen).sorted(), [], "\(screen.name) no longer fails these at the largest text size: delete them from largeTextExceptions")
            }
        }
    }

    // MARK: Helpers

    @MainActor
    private func open(_ screen: PrimaryScreen) throws {
        if let tab = screen.tab {
            let bar = app.tabBars.firstMatch
            XCTAssertTrue(bar.waitForExistence(timeout: 20), "\(screen.name): the shell must open signed in from fixtures")
            let button = bar.buttons[tab]
            if button.waitForExistence(timeout: 3) {
                button.tap()
            } else {
                // iPhone keeps the first tabs in the bar and folds the rest into More
                let more = bar.buttons["More"]
                XCTAssertTrue(more.waitForExistence(timeout: 10), "\(screen.name): no tab named \(tab) and no More tab")
                more.tap()
                let row = app.tables.staticTexts[tab].firstMatch
                XCTAssertTrue(row.waitForExistence(timeout: 10), "\(screen.name): \(tab) is not under More")
                row.tap()
            }
            XCTAssertTrue(app.navigationBars.firstMatch.waitForExistence(timeout: 10) || app.scrollViews.firstMatch.waitForExistence(timeout: 10), "\(screen.name) did not render")
            if screen.opensProject {
                let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Project tlysentinelios'")).firstMatch
                XCTAssertTrue(row.waitForExistence(timeout: 20), "\(screen.name): the Following list must show the fixture project")
                row.tap()
                XCTAssertTrue(app.scrollViews["follow-screen"].waitForExistence(timeout: 20) || app.otherElements["follow-screen"].waitForExistence(timeout: 5), "\(screen.name): the Follow screen did not open")
                // let the CI and versions reads settle so the audit sees the final layout
                let settled = app.descendants(matching: .any).matching(NSPredicate(format: "identifier IN {'tl-empty-state', 'tl-error-state', 'follow-freshness'} OR label IN {'Failing', 'Passing'}")).firstMatch
                XCTAssertTrue(settled.waitForExistence(timeout: 20), "\(screen.name): the Follow screen never settled")
            }
        } else {
            XCTAssertTrue(app.staticTexts["Kit gallery"].waitForExistence(timeout: 20), "\(screen.name) did not render")
        }
    }

    @MainActor
    private func gate(_ screen: PrimaryScreen) throws {
        launchFixtureMode(screen: screen.fixtureScreen, extraArguments: screen.followArguments)
        try open(screen)
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = "design-gate-\(screen.name)"
        attachment.lifetime = .keepAlways
        add(attachment)

        let allowed = Self.exceptions[screen.name] ?? []
        var seen: Set<String> = []
        var unexpected: [String] = []
        try app.performAccessibilityAudit(for: Self.auditTypes) { issue in
            let type = Self.name(of: issue.auditType)
            print("design gate \(screen.name): \(type): \(issue.compactDescription) on \(issue.element?.debugDescription ?? "no element")")
            if Self.isSystemSearchFieldClip(issue) { return true }
            seen.insert(type)
            if allowed.contains(type) { return true }
            unexpected.append("\(type): \(issue.compactDescription)")
            return false
        }
        XCTAssertEqual(unexpected, [], "\(screen.name) fails audit types that are not in its exception list")
        if Self.onPinnedRuntime {
            let stale = allowed.subtracting(seen).sorted()
            XCTAssertEqual(stale, [], "\(screen.name) no longer fails these audit types: delete them from DesignGateTests.exceptions")
        }
    }
}

extension DesignGateTests.PrimaryScreen {
    var followArguments: [String] { follow.map { ["-TallylineFixtureFollow", $0] } ?? [] }
}
