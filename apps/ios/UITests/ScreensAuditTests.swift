import XCTest

/// U12: every screen the DesignGateTests do not cover opens from fixtures
/// (`-TallylineFixtureMode`), runs the accessibility audit and attaches a
/// screenshot: issue detail, a property sheet, compose, the roadmap, settings
/// and each settings screen, and the signed-out sign-in screen. One test per
/// screen at the default text size, plus one run of all of them at the largest
/// accessibility size. There are no exceptions: a screen that fails the audit is
/// a screen that is not finished. Contrast is excluded as in the other gates:
/// `ContrastTests` covers the tokens.
final class ScreensAuditTests: TallylineUITestCase {
    override class var launchesAtSetUp: Bool { false }

    enum Screen: String, CaseIterable {
        case issueDetail = "issue-detail"
        case propertySheet = "property-sheet"
        case compose
        case roadmap
        case settings
        case settingsAccount = "settings-account"
        case settingsAgents = "settings-agents"
        case settingsAppearance = "settings-appearance"
        case settingsAppIcon = "settings-app-icon"
        case settingsSync = "settings-sync"
        case settingsWorkspaces = "settings-workspaces"
        case settingsAbout = "settings-about"
        case signIn = "sign-in"
    }

    private static let issueKey = "IOS-55200001"

    // MARK: Screens at the default text size

    @MainActor func testIssueDetail() throws { try gate(.issueDetail) }
    @MainActor func testPropertySheet() throws { try gate(.propertySheet) }
    @MainActor func testCompose() throws { try gate(.compose) }
    @MainActor func testRoadmap() throws { try gate(.roadmap) }
    @MainActor func testSettings() throws { try gate(.settings) }
    @MainActor func testSettingsAccount() throws { try gate(.settingsAccount) }
    @MainActor func testSettingsAgents() throws { try gate(.settingsAgents) }
    @MainActor func testSettingsAppearance() throws { try gate(.settingsAppearance) }
    @MainActor func testSettingsAppIcon() throws { try gate(.settingsAppIcon) }
    @MainActor func testSettingsSync() throws { try gate(.settingsSync) }
    @MainActor func testSettingsWorkspaces() throws { try gate(.settingsWorkspaces) }
    @MainActor func testSettingsAbout() throws { try gate(.settingsAbout) }
    @MainActor func testSignIn() throws { try gate(.signIn) }

    /// The largest accessibility text size, every screen: clipped text and
    /// element descriptions only, as in DesignGateTests.
    @MainActor
    func testScreensAtTheLargestTextSize() throws {
        // report every screen's failures in one run, not just the first screen's
        continueAfterFailure = true
        for screen in Screen.allCases {
            launchFixtureMode(screen: screen.fixtureScreen, extraArguments: Self.xxxlArguments)
            guard try open(screen) else { continue }
            try audit(DesignGateTests.largeTextAuditTypes, screen: screen, size: "xxxl")
        }
    }

    // MARK: Helpers

    @MainActor
    private func gate(_ screen: Screen) throws {
        launchFixtureMode(screen: screen.fixtureScreen)
        guard try open(screen) else { throw XCTSkip("\(screen.rawValue) is not offered by this build") }
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = "screens-audit-\(screen.rawValue)"
        attachment.lifetime = .keepAlways
        add(attachment)
        try audit(DesignGateTests.auditTypes, screen: screen, size: "default")
    }

    @MainActor
    private func audit(_ types: XCUIAccessibilityAuditType, screen: Screen, size: String) throws {
        // Compose focuses its title field on purpose, so the system keyboard (and its
        // suggestion bar) is on screen. The keyboard is not app UI: issues on elements
        // inside its frame are skipped. Everything above it is judged.
        let keyboard = app.keyboards.firstMatch
        let keyboardFrame = keyboard.exists ? keyboard.frame : .null
        try app.performAccessibilityAudit(for: types) { issue in
            print("screens audit \(screen.rawValue) \(size): \(DesignGateTests.name(of: issue.auditType)): \(issue.compactDescription) on \(issue.element?.debugDescription ?? "no element")")
            if let frame = issue.element?.frame, !keyboardFrame.isNull, keyboardFrame.contains(frame) { return true }
            if DesignGateTests.isSystemSearchFieldClip(issue) { return true }
            return false
        }
    }

    /// Navigates to the screen. False when the build does not offer it (the App
    /// icon row only exists when the build declares alternate icons).
    @MainActor
    private func open(_ screen: Screen) throws -> Bool {
        if screen == .signIn {
            XCTAssertTrue(app.staticTexts["Sign in to a workspace"].waitForExistence(timeout: 20), "The sign-in screen did not render")
            return true
        }
        let bar = app.tabBars.firstMatch
        XCTAssertTrue(bar.waitForExistence(timeout: 20), "\(screen.rawValue): the shell must open signed in from fixtures")
        switch screen {
        case .issueDetail:
            openIssueDetail()
        case .propertySheet:
            openIssueDetail()
            let pill = app.buttons["Triage"].firstMatch
            XCTAssertTrue(pill.waitForExistence(timeout: 20), "The issue detail shows the state pill")
            pill.tap()
            XCTAssertTrue(app.navigationBars["State"].waitForExistence(timeout: 10), "The state property sheet did not open")
        case .compose:
            bar.buttons["Issues"].tap()
            let new = app.buttons["New issue"].firstMatch
            XCTAssertTrue(new.waitForExistence(timeout: 20), "The Issues tab offers New issue")
            new.tap()
            XCTAssertTrue(app.navigationBars["New issue"].waitForExistence(timeout: 10), "Compose did not open")
        case .roadmap:
            openProject()
            let roadmap = app.buttons["Roadmap"].firstMatch
            XCTAssertTrue(roadmap.waitForExistence(timeout: 20), "The Follow header offers Roadmap")
            roadmap.tap()
            XCTAssertTrue(app.navigationBars["Roadmap"].waitForExistence(timeout: 10), "The roadmap did not open")
            XCTAssertTrue(app.staticTexts["Projects"].waitForExistence(timeout: 20) || app.staticTexts["Milestones"].waitForExistence(timeout: 5), "The roadmap lanes never loaded")
        case .settings:
            openSettings()
        case .settingsAccount:
            openSettings()
            push("Account", row: NSPredicate(format: "label BEGINSWITH 'member tlysentinelios' OR label BEGINSWITH 'Account'"))
        case .settingsAgents:
            openSettings()
            push("Agents", row: NSPredicate(format: "label == 'Agents'"))
            XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'agent-tlysentinelios'")).firstMatch.waitForExistence(timeout: 20), "The fixture agent never loaded")
        case .settingsAppearance:
            openSettings()
            push("Appearance", row: NSPredicate(format: "label == 'Appearance'"))
        case .settingsAppIcon:
            openSettings()
            let row = app.descendants(matching: .any).matching(NSPredicate(format: "label == 'App icon'")).firstMatch
            guard row.waitForExistence(timeout: 5) else {
                print("screens audit \(screen.rawValue): the build declares no alternate icons, so Settings has no App icon row")
                return false
            }
            push("App icon", row: NSPredicate(format: "label == 'App icon'"))
        case .settingsSync:
            openSettings()
            push("Sync", row: NSPredicate(format: "label BEGINSWITH 'Sync'"))
        case .settingsWorkspaces:
            openSettings()
            push("Workspace", row: NSPredicate(format: "label BEGINSWITH 'Workspace'"))
        case .settingsAbout:
            openSettings()
            push("About", row: NSPredicate(format: "label == 'About'"))
        case .signIn:
            break
        }
        return true
    }

    @MainActor
    private func openIssueDetail() {
        app.tabBars.firstMatch.buttons["Issues"].tap()
        let row = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", Self.issueKey)).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20), "The Issues tab lists the fixture issue")
        row.tap()
        XCTAssertTrue(app.navigationBars[Self.issueKey].waitForExistence(timeout: 20), "The issue detail did not open")
    }

    @MainActor
    private func openProject() {
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Project tlysentinelios'")).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 20), "The Following list must show the fixture project")
        row.tap()
        XCTAssertTrue(app.descendants(matching: .any)["follow-screen"].waitForExistence(timeout: 20), "The Follow screen did not open")
    }

    @MainActor
    private func openSettings() {
        let profile = app.navigationBars.buttons["Settings"].firstMatch
        XCTAssertTrue(profile.waitForExistence(timeout: 20), "The profile button opens Settings")
        profile.tap()
        XCTAssertTrue(app.navigationBars["Settings"].waitForExistence(timeout: 10), "Settings did not open")
        // the account name and workspace choices load from whoami
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Workspace'")).firstMatch.waitForExistence(timeout: 10), "Settings never loaded the account")
    }

    @MainActor
    private func push(_ title: String, row predicate: NSPredicate) {
        let row = app.descendants(matching: .any).matching(predicate).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 10), "Settings has no \(title) row")
        row.tap()
        XCTAssertTrue(app.navigationBars[title].waitForExistence(timeout: 10), "\(title) did not open")
    }
}

extension ScreensAuditTests.Screen {
    var fixtureScreen: String { self == .signIn ? "signed-out" : "app" }
}
