import XCTest

/// Shared UI-test scaffolding. Real flows land with the screens that own them.
class TallylineUITestCase: XCTestCase {
    var app: XCUIApplication!

    /// Launch arguments for the largest accessibility text size, shared by every large-text gate.
    static let xxxlArguments = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    /// Subclasses that start in fixture mode return false and call
    /// `launchFixtureMode` themselves.
    class var launchesAtSetUp: Bool { true }

    override func setUpWithError() throws {
        continueAfterFailure = false
        app = XCUIApplication()
        if Self.launchesAtSetUp { app.launch() }
    }

    /// Launches the Debug build in fixture mode: a stub signed-in session and
    /// bundled JSON instead of a server. `screen` picks the start screen
    /// ("app" for the shell, "kit-gallery" for the kit gallery).
    @MainActor
    func launchFixtureMode(screen: String = "app", extraArguments: [String] = []) {
        // launch() relaunches a running app itself; an explicit terminate() first
        // sometimes fails on CI simulators ("Failed to terminate") and fails the test
        app.launchArguments = ["-TallylineFixtureMode", "-TallylineFixtureScreen", screen] + extraArguments
        app.launch()
    }

    /// Budget for one element wait. A loaded CI simulator has taken about ten
    /// seconds to answer a single accessibility query, so a wait must outlast
    /// several queries; a 10-second budget was spent by one slow evaluation.
    static let elementTimeout: TimeInterval = 60

    /// Opens the fixture project's Follow screen from the Following tab. The list can
    /// still be settling when the row first exists, so the tap waits until the row is
    /// hittable and is repeated once if the Follow screen has not appeared.
    @MainActor
    @discardableResult
    func openFixtureProject(file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Project tlysentinelios'")).firstMatch
        let screen = app.descendants(matching: .any)["follow-screen"]
        XCTAssertTrue(row.waitForExistence(timeout: Self.elementTimeout), "The Following list must show the fixture project", file: file, line: line)
        let hittable = expectation(for: NSPredicate(format: "hittable == true"), evaluatedWith: row)
        wait(for: [hittable], timeout: Self.elementTimeout)
        row.tap()
        if !screen.waitForExistence(timeout: Self.elementTimeout), row.exists {
            row.tap()
        }
        XCTAssertTrue(screen.waitForExistence(timeout: Self.elementTimeout), "The Follow screen did not open", file: file, line: line)
        return screen
    }
}
