import XCTest

/// The kit gallery in fixture mode: every kit part in every state on one screen.
///
/// Audit types (R26): clipped text, Dynamic Type, hit regions and element
/// descriptions. Contrast is excluded on purpose: `ContrastTests` checks the
/// generated tokens against the DESIGN.md floors in light, dark and
/// high-contrast dark, and the audit's pixel sampling of redacted skeleton
/// blocks would report placeholder colours, not the tokens. The Dynamic Type
/// audit type is skipped at the largest size, where it only re-reports what
/// the clipped-text audit already covers.
final class KitGalleryTests: TallylineUITestCase {
    override class var launchesAtSetUp: Bool { false }

    @MainActor
    func testGalleryPassesTheAuditAtDefaultSize() throws {
        launchFixtureMode(screen: "kit-gallery")
        XCTAssertTrue(app.otherElements["kit-gallery"].waitForExistence(timeout: 20) || app.scrollViews["kit-gallery"].waitForExistence(timeout: 5))
        try app.performAccessibilityAudit(for: [.dynamicType, .sufficientElementDescription, .hitRegion, .textClipped]) { issue in Self.report(issue) }
    }

    /// The gallery is one tall scroll view: audit the bottom of it in its own
    /// test, because the hosted runner is slow enough that two audits in one
    /// test exceed the audit timeout.
    @MainActor
    func testGalleryBottomPassesTheAuditAtDefaultSize() throws {
        launchFixtureMode(screen: "kit-gallery")
        XCTAssertTrue(app.staticTexts["Kit gallery"].waitForExistence(timeout: 20))
        for _ in 0..<3 { app.swipeUp(velocity: .fast) }
        try app.performAccessibilityAudit(for: [.dynamicType, .sufficientElementDescription, .hitRegion, .textClipped]) { issue in Self.report(issue) }
    }

    @MainActor
    func testGalleryPassesTheAuditAtTheLargestTextSize() throws {
        launchFixtureMode(screen: "kit-gallery", extraArguments: ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
        XCTAssertTrue(app.staticTexts["Kit gallery"].waitForExistence(timeout: 20))
        try app.performAccessibilityAudit(for: [.sufficientElementDescription, .textClipped]) { issue in Self.report(issue) }
    }

    @MainActor
    func testBrandFontsAreRegistered() {
        launchFixtureMode(screen: "kit-gallery")
        let ui = app.staticTexts["kit-font-ui"]
        let mono = app.staticTexts["kit-font-mono"]
        XCTAssertTrue(ui.waitForExistence(timeout: 20))
        XCTAssertTrue(ui.label.hasPrefix("AtkinsonHyperlegibleNext"), "UI face resolved to \(ui.label)")
        XCTAssertTrue(mono.label.hasPrefix("CommitMono"), "Data face resolved to \(mono.label)")
    }

    @MainActor
    func testGalleryScreenshotsInLightAndDark() {
        addTeardownBlock { XCUIDevice.shared.appearance = .light }
        for (name, appearance) in [("light", XCUIDevice.Appearance.light), ("dark", XCUIDevice.Appearance.dark)] {
            XCUIDevice.shared.appearance = appearance
            launchFixtureMode(screen: "kit-gallery")
            XCTAssertTrue(app.staticTexts["Kit gallery"].waitForExistence(timeout: 20))
            let attachment = XCTAttachment(screenshot: app.screenshot())
            attachment.name = "kit-gallery-\(name)"
            attachment.lifetime = .keepAlways
            add(attachment)
        }
        XCUIDevice.shared.appearance = .light
    }

    @MainActor
    func testFixtureShellOpensSignedIn() {
        launchFixtureMode()
        XCTAssertFalse(app.staticTexts["Sign in to a workspace"].waitForExistence(timeout: 5), "Fixture mode must skip sign-in")
        XCTAssertTrue(app.tabBars.firstMatch.waitForExistence(timeout: 20))
        let fixtureProject = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Project tlysentinelios'")).firstMatch
        XCTAssertTrue(fixtureProject.waitForExistence(timeout: 20), "The shell must show data served from the bundled fixtures")
    }

    @MainActor
    func testButtonsRespondAndALoadingButtonDoesNot() {
        launchFixtureMode(screen: "kit-gallery")
        let taps = app.staticTexts["kit-taps"]
        XCTAssertTrue(taps.waitForExistence(timeout: 20))
        XCTAssertEqual(taps.label, "Taps: 0")
        app.buttons["Create"].tap()
        XCTAssertEqual(taps.label, "Taps: 1")
        XCTAssertTrue(app.buttons["Saving…"].exists)
        app.buttons["Saving…"].tap()
        XCTAssertEqual(taps.label, "Taps: 1", "A loading button must ignore input")
    }

    /// Logs which element failed so a CI failure names it; never suppresses.
    @MainActor
    private static func report(_ issue: XCUIAccessibilityAuditIssue) -> Bool {
        print("audit issue: \(issue.compactDescription) on \(issue.element?.debugDescription ?? "no element")")
        return false
    }
}
