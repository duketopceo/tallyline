import XCTest
@testable import TallylineCore

/// Source-tree rules for the iOS app, checked on every PR (Linux and macOS).
/// They exist because generated SwiftUI drifts toward custom glass, raw
/// animation curves and system colours.
final class SourceLintTests: XCTestCase {
    private var root: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()  // TallylineCoreTests
            .deletingLastPathComponent()  // Tests
            .deletingLastPathComponent()  // apps/ios
    }

    private func swiftFiles(under subpaths: [String]) -> [(path: String, text: String)] {
        var out: [(String, String)] = []
        for sub in subpaths {
            let dir = root.appendingPathComponent(sub)
            guard let walker = FileManager.default.enumerator(at: dir, includingPropertiesForKeys: nil) else { continue }
            for case let url as URL in walker where url.pathExtension == "swift" {
                if let text = try? String(contentsOf: url, encoding: .utf8) {
                    out.append((url.path.replacingOccurrences(of: root.path + "/", with: ""), text))
                }
            }
        }
        return out
    }

    private func offenders(_ patterns: [String], allowedPathContains allowed: [String], in files: [(path: String, text: String)]) -> [String] {
        files.flatMap { file -> [String] in
            guard !allowed.contains(where: { file.path.contains($0) }) else { return [] }
            return file.text.split(separator: "\n", omittingEmptySubsequences: false).enumerated().compactMap { index, line in
                let code = line.split(separator: "//", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? ""
                guard patterns.contains(where: { code.contains($0) }) else { return nil }
                return "\(file.path):\(index + 1): \(line.trimmingCharacters(in: .whitespaces))"
            }
        }
    }

    private var appFiles: [(path: String, text: String)] {
        swiftFiles(under: ["Sources/tallyline_ios", "Sources/TallylineDesign", "Extensions", "AppTarget"])
    }

    func testNoCustomGlassOutsideTheShell() {
        let bad = offenders(["glassEffect", "GlassEffectContainer", ".ultraThinMaterial", ".regularMaterial", ".thickMaterial", ".thinMaterial"], allowedPathContains: ["tallyline_ios/Shell/"], in: appFiles)
        XCTAssertEqual(bad, [], "Content stays on solid Silver Lining surfaces; glass belongs to native chrome in Shell/")
    }

    func testNoRawAnimationCurvesOutsideMotion() {
        let bad = offenders([".easeInOut", ".easeIn(", ".easeOut(", ".linear(duration", ".timingCurve(", ".interpolatingSpring", ".interactiveSpring"], allowedPathContains: ["Motion.swift"], in: appFiles)
        XCTAssertEqual(bad, [], "Name a MotionToken instead of writing a curve")
    }

    /// DESIGN.md Motion: no springs and no bounce anywhere, Motion.swift included.
    private static let springPatterns = [".spring(", ".spring)", ".smooth", ".snappy", ".bouncy", "bounce:", "dampingFraction", ".interpolatingSpring", ".interactiveSpring", "Spring("]

    func testNoSpringsOrBounceAnywhere() {
        let bad = offenders(Self.springPatterns, allowedPathContains: [], in: appFiles)
        XCTAssertEqual(bad, [], "Motion is a 120-180 ms timing curve; springs and bounce are banned (DESIGN.md Motion)")
    }

    func testSpringRuleCatchesFixturesAndPassesRetunedMotion() {
        let fixtures = [
            (path: "Sources/TallylineDesign/Motion.swift", text: "static let a: Animation = .spring(duration: 0.2, bounce: 0)"),
            (path: "Sources/tallyline_ios/X.swift", text: "withAnimation(.bouncy) { }"),
            (path: "Sources/tallyline_ios/Y.swift", text: "Animation.interpolatingSpring(stiffness: 1, damping: 1)"),
            (path: "Sources/tallyline_ios/Z.swift", text: "withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) { }"),
        ]
        XCTAssertEqual(offenders(Self.springPatterns, allowedPathContains: [], in: fixtures).count, fixtures.count)
        let motion = appFiles.filter { $0.path.hasSuffix("TallylineDesign/Motion.swift") }
        XCTAssertEqual(motion.count, 1, "Motion.swift must be part of the scanned tree")
        XCTAssertEqual(offenders(Self.springPatterns, allowedPathContains: [], in: motion), [])
    }

    func testMotionSwiftReadsGeneratedTokensOnly() throws {
        let motion = try String(contentsOf: root.appendingPathComponent("Sources/TallylineDesign/Motion.swift"), encoding: .utf8)
        XCTAssertTrue(motion.contains("SilverLiningMotion"))
        XCTAssertTrue(motion.contains(".timingCurve("))
        let ms = [SilverLiningMotion.fast, SilverLiningMotion.base, SilverLiningMotion.slow]
        for d in ms { XCTAssertTrue((0.12...0.18).contains(d), "\(d) is outside 120-180 ms") }
        let e = SilverLiningMotion.easing
        XCTAssertTrue(e == (0.2, 0, 0, 1))
    }

    func testNoSystemColoursOrHexLiterals() {
        let bad = offenders(["Color(red:", "Color(white:", "UIColor(red:", "Color.red", "Color.blue", "Color.green", "Color.orange", "Color.yellow", "Color.pink", "Color.purple", "Color.gray", ".foregroundColor(", "Color(hex"], allowedPathContains: ["TallylineDesign/Theme.swift"], in: appFiles)
        XCTAssertEqual(bad, [], "Colours come from Theme (Silver Lining tokens)")
    }

    func testOneDeploymentFloor() throws {
        func read(_ path: String) throws -> String { try String(contentsOf: root.appendingPathComponent(path), encoding: .utf8) }
        XCTAssertTrue(try read("Package.swift").contains(".iOS(.v18)"))
        XCTAssertTrue(try read("project.yml").contains("iOS: \"18.0\""))
        let script = try read("scripts/xtool-testflight.sh")
        XCTAssertTrue(script.contains("\"MinimumOSVersion\": \"18.0\""))
        XCTAssertFalse(script.contains("\"MinimumOSVersion\": \"26.0\""))
    }

    // ── Control kit (R12, DESIGN.md Control Kit) ────────────────────────

    /// System button styles are allowed only inside TallylineDesign/Kit/. Files
    /// that predate the kit keep a ceiling on how many they may hold; U12
    /// migrates each screen onto the kit and deletes its entry. The count can
    /// only go down: a new use in an unlisted file, or one more in a listed
    /// file, fails.
    static let buttonStyleBaseline: [String: Int] = [
        "Sources/tallyline_ios/Compose/CreateIssueView.swift": 1,
        "Sources/tallyline_ios/Detail/IssueDetailView.swift": 2,
        "Sources/tallyline_ios/Home/HomeView.swift": 2,
        "Sources/tallyline_ios/Projects/ProjectListView.swift": 1,
        "Sources/tallyline_ios/Roadmap/RoadmapView.swift": 1,
        "Sources/tallyline_ios/SignInViews.swift": 4,
        "Sources/TallylineDesign/Components/PulseBar.swift": 1,
    ]

    private func buttonStyleCounts(in files: [(path: String, text: String)]) -> [String: Int] {
        var counts: [String: Int] = [:]
        for file in files where !file.path.contains("TallylineDesign/Kit/") {
            let n = file.text.split(separator: "\n", omittingEmptySubsequences: false).filter { line in
                (line.split(separator: "//", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? "").contains("buttonStyle(")
            }.count
            if n > 0 { counts[file.path] = n }
        }
        return counts
    }

    func testButtonStyleOnlyInTheKitWithinTheBaseline() {
        let counts = buttonStyleCounts(in: appFiles)
        let over = counts.filter { $0.value > (Self.buttonStyleBaseline[$0.key] ?? 0) }
            .map { "\($0.key): \($0.value) uses, baseline \(Self.buttonStyleBaseline[$0.key] ?? 0). Use TLButton or a TL*ButtonStyle from TallylineDesign/Kit" }
        XCTAssertEqual(over.sorted(), [])
        let stale = Self.buttonStyleBaseline.filter { (counts[$0.key] ?? 0) < $0.value }.keys.sorted()
        XCTAssertEqual(stale, [], "Lower these baseline entries (or delete them): the file now uses fewer system button styles")
    }

    func testButtonStyleRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/New.swift", text: "Button(\"x\") {}.buttonStyle(.borderedProminent)"),
            (path: "Sources/TallylineDesign/Kit/TLX.swift", text: "x.buttonStyle(TLPlainButtonStyle())"),
            (path: "Sources/tallyline_ios/Commented.swift", text: "// .buttonStyle(.plain)"),
        ]
        XCTAssertEqual(buttonStyleCounts(in: files), ["Sources/tallyline_ios/New.swift": 1])
    }

    func testFontsComeFromTheTypeHelper() {
        let bad = offenders(["Font.custom(", ".custom(\""], allowedPathContains: ["TallylineDesign/Kit/TLFont.swift"], in: appFiles)
        XCTAssertEqual(bad, [], "Use .font(.tl(style)); only TLFont resolves a face (DESIGN.md iOS Mapping, Fonts)")
    }

    func testKitIsExtensionSafeAndTokenOnly() {
        let kit = appFiles.filter { $0.path.contains("TallylineDesign/Kit/") }
        XCTAssertGreaterThanOrEqual(kit.count, 12, "The kit files must be part of the scanned tree")
        let bad = offenders(["UIApplication", "UIScreen.main", "openURL", "UIDevice.current", "import tallyline_ios"], allowedPathContains: [], in: kit)
        XCTAssertEqual(bad, [], "Kit code is compiled into the widget: no app-only API")
        let literals = offenders([".font(.system(", ".font(.body", ".font(.caption", ".font(.title", ".font(.headline", ".font(.footnote", "Color(uiColor", "Color(.system"], allowedPathContains: [], in: kit)
        XCTAssertEqual(literals, [], "Kit text uses .tl(style); kit colour uses Theme")
    }

    func testKitShipsEveryPartDESIGNNames() throws {
        let kit = Set(appFiles.filter { $0.path.contains("TallylineDesign/Kit/") }.map { URL(fileURLWithPath: $0.path).lastPathComponent })
        for name in ["TLButtonStyle", "TLIconButton", "TLField", "TLRow", "TLSection", "TLMenu", "TLToggleStyle", "TLPickerStyle", "TLSkeleton", "TLEmptyState", "TLErrorState", "TLFont"] {
            XCTAssertTrue(kit.contains("\(name).swift"), "Kit/\(name).swift is missing")
        }
    }

    func testFixtureModeIsDebugOnly() throws {
        let app = appFiles.filter { $0.path.contains("tallyline_ios/App/") }
        XCTAssertGreaterThanOrEqual(app.count, 2)
        for file in app { XCTAssertTrue(file.text.hasPrefix("#if os(iOS) && DEBUG"), "\(file.path) must be compiled out of Release builds") }
    }
}
