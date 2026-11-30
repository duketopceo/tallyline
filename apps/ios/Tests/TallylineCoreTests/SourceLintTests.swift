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

    static let rawColourPatterns = ["Color(red:", "Color(white:", "UIColor(red:", "Color.red", "Color.blue", "Color.green", "Color.orange", "Color.yellow", "Color.pink", "Color.purple", "Color.gray", ".foregroundColor(", "Color(hex"]
    static let rawColourAllowedPaths = ["TallylineDesign/Theme.swift"]

    func testNoSystemColoursOrHexLiterals() {
        let bad = offenders(Self.rawColourPatterns, allowedPathContains: Self.rawColourAllowedPaths, in: appFiles)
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
    static let buttonStyleBaseline: [String: Int] = [:]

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

    // ── Ratchets for the screens U11 and U12 migrate (R14, R16) ─────────

    /// Counts matches of `pattern` per file in code (comments stripped), skipping the kit.
    private func counts(of pattern: String, in files: [(path: String, text: String)]) -> [String: Int] {
        guard let regex = try? NSRegularExpression(pattern: pattern) else { return [:] }
        var out: [String: Int] = [:]
        for file in files where !file.path.contains("TallylineDesign/Kit/") {
            // strip block comments, then // comments line by line, and match across the rest so a call
            // split over several lines still counts
            let withoutBlocks = file.text.replacingOccurrences(of: #"/\*[\s\S]*?\*/"#, with: "", options: .regularExpression)
            let code = withoutBlocks.split(separator: "\n", omittingEmptySubsequences: false)
                .map { String($0.split(separator: "//", maxSplits: 1, omittingEmptySubsequences: false).first ?? "") }
                .joined(separator: "\n")
            let n = regex.numberOfMatches(in: code, range: NSRange(code.startIndex..., in: code))
            if n > 0 { out[file.path] = n }
        }
        return out
    }

    private func ratchetProblems(_ counts: [String: Int], baseline: [String: Int], hint: String) -> (over: [String], stale: [String]) {
        let over = counts.filter { $0.value > (baseline[$0.key] ?? 0) }
            .map { "\($0.key): \($0.value) found, baseline \(baseline[$0.key] ?? 0). \(hint)" }.sorted()
        let stale = baseline.filter { (counts[$0.key] ?? 0) < $0.value }.keys.sorted()
        return (over, stale)
    }

    /// A spacing literal is `.padding(12)`, `.padding(.horizontal, 8)` or `spacing: 4`. The same
    /// pattern tools/design-audit counts. Spacing comes from Theme.spacing*. Per-file ceilings, shrink
    /// only: U11 and U12 delete an entry when they migrate its screen.
    static let spacingPattern = #"\.padding\(\s*(?:\.\w+\s*,\s*)?-?\d|\bspacing:\s*-?\d"#
    static let spacingLiteralBaseline: [String: Int] = [:]

    func testSpacingLiteralsStayWithinTheBaseline() {
        let problems = ratchetProblems(counts(of: Self.spacingPattern, in: appFiles), baseline: Self.spacingLiteralBaseline, hint: "Use Theme.spacing*")
        XCTAssertEqual(problems.over, [])
        XCTAssertEqual(problems.stale, [], "Lower these baseline entries (or delete them): the file now has fewer spacing literals")
    }

    func testSpacingRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/New.swift", text: "VStack(spacing: 8) { Text(\"x\").padding(12).padding(.horizontal, 4) }"),
            (path: "Sources/tallyline_ios/Tokens.swift", text: "VStack(spacing: Theme.spacing2) { Text(\"x\").padding(Theme.spacing3) }"),
            (path: "Sources/TallylineDesign/Kit/TLX.swift", text: "x.padding(4)"),
            (path: "Sources/tallyline_ios/Commented.swift", text: "// .padding(8)"),
        ]
        XCTAssertEqual(counts(of: Self.spacingPattern, in: files), ["Sources/tallyline_ios/New.swift": 3])
    }

    func testRatchetCountersSeeMultilineCallsAndSkipBlockComments() {
        let files = [
            (path: "Sources/tallyline_ios/Split.swift", text: "Text(\"x\")\n    .padding(\n        12\n    )\n    .pickerStyle(\n        .segmented\n    )"),
            (path: "Sources/tallyline_ios/Block.swift", text: "/* .padding(12)\n   .pickerStyle(.segmented) */\nText(\"x\")"),
        ]
        XCTAssertEqual(counts(of: Self.spacingPattern, in: files), ["Sources/tallyline_ios/Split.swift": 1])
        XCTAssertEqual(counts(of: Self.systemControlStylePattern, in: files), ["Sources/tallyline_ios/Split.swift": 1])
    }

    /// System picker, toggle and menu styles (`.pickerStyle(.segmented)`) are allowed only through
    /// the kit's styles, which are named TL*. Shrink only.
    static let systemControlStylePattern = #"(?:menuStyle|pickerStyle|toggleStyle)\(\s*\."#
    static let systemControlStyleBaseline: [String: Int] = [:]

    func testSystemControlStylesStayWithinTheBaseline() {
        let problems = ratchetProblems(counts(of: Self.systemControlStylePattern, in: appFiles), baseline: Self.systemControlStyleBaseline, hint: "Use TLPickerStyle, TLToggleStyle or TLMenu")
        XCTAssertEqual(problems.over, [])
        XCTAssertEqual(problems.stale, [], "Lower these baseline entries (or delete them): the file now uses fewer system control styles")
    }

    func testSystemControlStyleRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/New.swift", text: "Picker(\"p\", selection: $x) {}.pickerStyle(.segmented)"),
            (path: "Sources/tallyline_ios/Kitted.swift", text: "Toggle(\"t\", isOn: $on).toggleStyle(TLToggleStyle())"),
        ]
        XCTAssertEqual(counts(of: Self.systemControlStylePattern, in: files), ["Sources/tallyline_ios/New.swift": 1])
    }

    func testRawColourRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/New.swift", text: "Text(\"x\").foregroundStyle(Color(red: 0.1, green: 0.2, blue: 0.3))"),
            (path: "Sources/tallyline_ios/Tokens.swift", text: "Text(\"x\").foregroundStyle(Theme.ink)"),
        ]
        XCTAssertEqual(offenders(Self.rawColourPatterns, allowedPathContains: Self.rawColourAllowedPaths, in: files).count, 1)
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

    // ── Follow screens (U11: R14, R15, R20) ──────────────────────────────

    /// The Follow and Following views are built on the kit alone: no system button style, no raw `Button`
    /// (`TLButton`, `TLIconButton` and `TLRow(action:)` carry the 44 pt hit region), no spacing literal,
    /// no `Font.custom`, no system control style. They carry no baseline entry and may not gain one.
    private var followFiles: [(path: String, text: String)] {
        appFiles.filter { $0.path.contains("tallyline_ios/Follow/") || $0.path.hasSuffix("tallyline_ios/Following/FollowingView.swift") }
    }

    func testFollowViewsUseOnlyKitControls() {
        XCTAssertGreaterThanOrEqual(followFiles.count, 9, "The Follow views must be part of the scanned tree")
        XCTAssertEqual(offenders(["buttonStyle(", " Button(", "{Button(", ".borderedProminent", ".bordered)", "ProgressView(", "ContentUnavailableView("], allowedPathContains: [], in: followFiles), [],
                       "Follow uses TLButton, TLIconButton, TLRow(action:), TLSkeleton, TLEmptyState and TLErrorState")
        XCTAssertEqual(counts(of: Self.spacingPattern, in: followFiles), [:], "Use Theme.spacing*")
        XCTAssertEqual(counts(of: Self.systemControlStylePattern, in: followFiles), [:], "Use the kit's picker, toggle and menu styles")
        XCTAssertEqual(offenders([".font(.body", ".font(.caption", ".font(.footnote", ".font(.headline", ".font(.title", ".font(.system("], allowedPathContains: [], in: followFiles), [],
                       "Follow text is .font(.tl(style))")
    }

    func testFollowFilesDoNotHideInsideTheBaselines() {
        for path in Array(Self.buttonStyleBaseline.keys) + Array(Self.spacingLiteralBaseline.keys) + Array(Self.systemControlStyleBaseline.keys) {
            XCTAssertFalse(path.contains("tallyline_ios/Follow"), "\(path): Follow files carry no baseline entry")
        }
    }

    func testFollowRuleCatchesFixtures() {
        let files = [(path: "Sources/tallyline_ios/Follow/X.swift", text: "    Button(\"x\") {}.buttonStyle(.plain)")]
        XCTAssertEqual(offenders(["buttonStyle(", " Button("], allowedPathContains: [], in: files).count, 1)
        let kit = [(path: "Sources/tallyline_ios/Follow/Y.swift", text: "    TLButton(\"x\", action: {})")]
        XCTAssertEqual(offenders(["buttonStyle(", " Button("], allowedPathContains: [], in: kit), [])
    }

    // ── System effects and spinners (U12) ────────────────────────────────

    static let systemEffectPatterns = ["navigationTransition(", "matchedTransitionSource(", ".symbolEffect("]

    func testNoSystemTransitionsOrSymbolEffects() {
        let bad = offenders(Self.systemEffectPatterns, allowedPathContains: [], in: appFiles)
        XCTAssertEqual(bad, [], "Motion is a MotionToken fade; no zoom transitions or symbol effects (DESIGN.md Motion)")
    }

    func testSystemEffectRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/A.swift", text: "x.navigationTransition(.zoom(sourceID: 1, in: ns))"),
            (path: "Sources/tallyline_ios/B.swift", text: "x.matchedTransitionSource(id: 1, in: ns)"),
            (path: "Sources/TallylineDesign/C.swift", text: "x.contentTransition(.symbolEffect(.replace))"),
            (path: "Sources/tallyline_ios/D.swift", text: "x.contentTransition(.opacity)"),
            (path: "Sources/tallyline_ios/E.swift", text: "// x.navigationTransition(.zoom)"),
        ]
        XCTAssertEqual(offenders(Self.systemEffectPatterns, allowedPathContains: [], in: files).count, 3)
    }

    func testNoProgressViewOutsideTheSkeleton() {
        for sub in ["Sources/tallyline_ios", "Sources/TallylineDesign/Components", "Extensions"] {
            XCTAssertFalse(swiftFiles(under: [sub]).isEmpty, "\(sub) must be part of the scanned tree")
        }
        let bad = offenders(["ProgressView("], allowedPathContains: ["TallylineDesign/Kit/TLSkeleton.swift"], in: appFiles)
        XCTAssertEqual(bad, [], "Loading is a TLSkeleton over the real layout, never a ProgressView spinner")
    }

    func testProgressViewRuleCatchesFixtures() {
        let files = [
            (path: "Sources/tallyline_ios/A.swift", text: "ProgressView()"),
            (path: "Sources/tallyline_ios/B.swift", text: "ProgressView(value: 0.5)"),
            (path: "Sources/TallylineDesign/Kit/TLSkeleton.swift", text: "ProgressView()"),
            (path: "Sources/tallyline_ios/C.swift", text: "TLSkeleton(rows: 3)"),
        ]
        XCTAssertEqual(offenders(["ProgressView("], allowedPathContains: ["TallylineDesign/Kit/TLSkeleton.swift"], in: files).count, 2)
    }

    func testFixtureModeIsDebugOnly() throws {
        let app = appFiles.filter { $0.path.contains("tallyline_ios/App/") }
        XCTAssertGreaterThanOrEqual(app.count, 2)
        for file in app { XCTAssertTrue(file.text.hasPrefix("#if os(iOS) && DEBUG"), "\(file.path) must be compiled out of Release builds") }
    }
}
