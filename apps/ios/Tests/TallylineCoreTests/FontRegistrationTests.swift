import Foundation
import XCTest
@testable import TallylineCore

/// The brand fonts (KTD11) must be in the bundle on every build path: the app
/// and widget through `project.yml`, the xtool sideload through `xtool.yml`, and
/// all of them registered in `UIAppFonts`. A font listed in one place and not
/// another ships as a silent fallback to the system face.
final class FontRegistrationTests: XCTestCase {
    private var root: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
    }

    private func read(_ path: String) throws -> String {
        try String(contentsOf: root.appendingPathComponent(path), encoding: .utf8)
    }

    private func fontFiles(in yaml: String) -> Set<String> {
        Set(yaml.split(separator: "\n").compactMap { line -> String? in
            guard let range = line.range(of: "Resources/Fonts/") else { return nil }
            let name = line[range.upperBound...].trimmingCharacters(in: .whitespaces)
            return name.hasSuffix(".ttf") || name.hasSuffix(".otf") ? name : nil
        })
    }

    /// Fonts listed in project.yml's app target, widget and share targets, xtool.yml and the
    /// three Info.plists must be the same set. Returns what differs.
    static func agreementProblems(projectYML: String, xtoolYML: String, appPlist: String, widgetPlist: String, sharePlist: String, expected: Set<String>, files: (String) -> Set<String>, plistFiles: (String) -> Set<String>) -> [String] {
        let sections = projectYML.components(separatedBy: "\n  Tallyline")
        let app = sections.first { $0.hasPrefix(":") } ?? ""
        let widgets = sections.first { $0.hasPrefix("Widgets:") } ?? ""
        let share = sections.first { $0.hasPrefix("Share:") } ?? ""
        let sets: [(String, Set<String>)] = [
            ("project.yml app target", files(app)),
            ("project.yml widget target", files(widgets)),
            ("project.yml share target", files(share)),
            ("xtool.yml", files(xtoolYML)),
            ("Info.plist UIAppFonts", plistFiles(appPlist)),
            ("widget Info.plist UIAppFonts", plistFiles(widgetPlist)),
            ("share Info.plist UIAppFonts", plistFiles(sharePlist)),
        ]
        return sets.compactMap { name, set in
            set == expected ? nil : "\(name) lists \(set.sorted()), expected \(expected.sorted())"
        }
    }

    private func plistFonts(_ plist: String) -> Set<String> {
        guard let object = try? PropertyListSerialization.propertyList(from: Data(plist.utf8), format: nil),
              let fonts = (object as? [String: Any])?["UIAppFonts"] as? [String]
        else { return [] }
        return Set(fonts)
    }

    private var expected: Set<String> { Set(BrandFonts.all.map(\.fileName)) }

    func testEveryFontIsListedWhereItShips() throws {
        let problems = Self.agreementProblems(
            projectYML: try read("project.yml"), xtoolYML: try read("xtool.yml"),
            appPlist: try read("Info.plist"), widgetPlist: try read("Extensions/Widgets/Info.plist"), sharePlist: try read("Extensions/Share/Info.plist"),
            expected: expected, files: fontFiles, plistFiles: plistFonts
        )
        XCTAssertEqual(problems, [])
    }

    func testAgreementFailsWhenAFontIsInProjectYMLButNotXtoolYML() throws {
        let project = try read("project.yml")
        let extra = "\n      - path: Resources/Fonts/Extra-Regular.ttf"
        let drifted = project.replacingOccurrences(of: "      - path: Resources/Fonts/CommitMono-Regular.ttf", with: "      - path: Resources/Fonts/CommitMono-Regular.ttf" + extra)
        XCTAssertNotEqual(drifted, project)
        let problems = Self.agreementProblems(
            projectYML: drifted, xtoolYML: try read("xtool.yml"),
            appPlist: try read("Info.plist"), widgetPlist: try read("Extensions/Widgets/Info.plist"), sharePlist: try read("Extensions/Share/Info.plist"),
            expected: expected, files: fontFiles, plistFiles: plistFonts
        )
        XCTAssertFalse(problems.isEmpty, "A font in project.yml and not in xtool.yml must fail the agreement")
        XCTAssertTrue(problems.contains { $0.contains("project.yml") })
    }

    func testFontFilesExistAndCarryTheirPostScriptName() throws {
        for face in BrandFonts.all {
            let data = try Data(contentsOf: root.appendingPathComponent("Resources/Fonts/\(face.fileName)"))
            let ascii = Data(face.postScriptName.utf8)
            let utf16 = Data(face.postScriptName.utf16.flatMap { [UInt8($0 >> 8), UInt8($0 & 0xff)] })
            XCTAssertTrue(data.range(of: ascii) != nil || data.range(of: utf16) != nil, "\(face.fileName) does not carry \(face.postScriptName)")
        }
    }

    func testLicencesShipBesideTheFonts() throws {
        for name in BrandFonts.licenceFiles {
            let text = try read("Resources/Fonts/\(name)")
            XCTAssertTrue(text.contains("SIL OPEN FONT LICENSE Version 1.1"), name)
        }
        let xtool = try read("xtool.yml")
        let project = try read("project.yml")
        for name in BrandFonts.licenceFiles {
            XCTAssertTrue(xtool.contains(name), "\(name) missing from xtool.yml")
            XCTAssertEqual(project.components(separatedBy: "Resources/Fonts/\(name)").count - 1, 3, "\(name) must ship in the app, the widget and the share extension")
        }
    }

    func testFacesAreUniqueAndCoverTheTokenWeights() {
        XCTAssertEqual(Set(BrandFonts.all.map(\.postScriptName)).count, BrandFonts.all.count)
        XCTAssertEqual(Set(BrandFonts.all.filter { $0.fileName.hasPrefix("Atkinson") }.map(\.weight)), [400, 500, 600])
    }
}
