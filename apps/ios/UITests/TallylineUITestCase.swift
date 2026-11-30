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
        if app.state != .notRunning { app.terminate() }
        app.launchArguments = ["-TallylineFixtureMode", "-TallylineFixtureScreen", screen] + extraArguments
        app.launch()
    }
}
