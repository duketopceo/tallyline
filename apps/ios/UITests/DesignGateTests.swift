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
    }

    /// The signed-in tabs, plus the kit gallery. U11 adds the Follow screen here
    /// and `exceptions` gains no entry for it.
    static let screens: [PrimaryScreen] = [
        PrimaryScreen(name: "home", tab: "Home", fixtureScreen: "app"),
        PrimaryScreen(name: "now", tab: "Now", fixtureScreen: "app"),
        PrimaryScreen(name: "issues", tab: "Issues", fixtureScreen: "app"),
        PrimaryScreen(name: "projects", tab: "Projects", fixtureScreen: "app"),
        PrimaryScreen(name: "review", tab: "Review", fixtureScreen: "app"),
        PrimaryScreen(name: "search", tab: "Search", fixtureScreen: "app"),
        PrimaryScreen(name: "kit-gallery", tab: nil, fixtureScreen: "kit-gallery"),
    ]

    /// Screen name to the audit type names it is known to fail. Shrink only.
    static let exceptions: [String: Set<String>] = [
        "issues": ["dynamicType"],
        "projects": ["dynamicType", "textClipped"],
        "review": ["dynamicType", "textClipped"],
        "search": ["dynamicType", "textClipped"],
    ]

    /// The same, for the largest accessibility text size. Shrink only.
    static let largeTextExceptions: [String: Set<String>] = [
        "projects": ["textClipped"],
        "search": ["textClipped"],
    ]

    static let auditTypes: XCUIAccessibilityAuditType = [.dynamicType, .sufficientElementDescription, .hitRegion, .textClipped]
    static let largeTextAuditTypes: XCUIAccessibilityAuditType = [.sufficientElementDescription, .textClipped]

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

    @MainActor func testHomeGate() throws { try gate(Self.screen("home")) }
    @MainActor func testNowGate() throws { try gate(Self.screen("now")) }
    @MainActor func testIssuesGate() throws { try gate(Self.screen("issues")) }
    @MainActor func testProjectsGate() throws { try gate(Self.screen("projects")) }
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
            launchFixtureMode(screen: screen.fixtureScreen, extraArguments: ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
            try open(screen)
            let allowed = Self.largeTextExceptions[screen.name] ?? []
            var seen: Set<String> = []
            var failed: [String] = []
            try app.performAccessibilityAudit(for: Self.largeTextAuditTypes) { issue in
                let type = Self.name(of: issue.auditType)
                print("design gate large text \(screen.name): \(type): \(issue.compactDescription)")
                seen.insert(type)
                if allowed.contains(type) { return true }
                failed.append("\(type): \(issue.compactDescription)")
                return false
            }
            XCTAssertEqual(failed, [], "\(screen.name) at the largest text size fails audit types that are not in largeTextExceptions")
            XCTAssertEqual(allowed.subtracting(seen).sorted(), [], "\(screen.name) no longer fails these at the largest text size: delete them from largeTextExceptions")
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
        } else {
            XCTAssertTrue(app.staticTexts["Kit gallery"].waitForExistence(timeout: 20), "\(screen.name) did not render")
        }
    }

    @MainActor
    private func gate(_ screen: PrimaryScreen) throws {
        launchFixtureMode(screen: screen.fixtureScreen)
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
            seen.insert(type)
            if allowed.contains(type) { return true }
            unexpected.append("\(type): \(issue.compactDescription)")
            return false
        }
        XCTAssertEqual(unexpected, [], "\(screen.name) fails audit types that are not in its exception list")
        let stale = allowed.subtracting(seen).sorted()
        XCTAssertEqual(stale, [], "\(screen.name) no longer fails these audit types: delete them from DesignGateTests.exceptions")
    }
}
