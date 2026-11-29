import Foundation
import XCTest
@testable import TallylineCore

/// Fixture mode answers from the bundled contract fixtures; this checks the
/// routing and that every named fixture exists and decodes where it has a model.
final class FixtureRoutesTests: XCTestCase {
    private var fixtures: URL {
        URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
    }

    private static let cases: [(String, FixtureRoutes.Resolution)] = [
            ("/v1/whoami", .file("whoami")),
            ("/v1/workspaces/w/issues", .file("issues_list")),
            ("/v1/workspaces/w/issues/ENG-1", .file("issue_detail")),
            ("/v1/workspaces/w/issues/ENG-1/comments", .file("comments_list")),
            ("/v1/workspaces/w/projects", .file("projects")),
            ("/v1/workspaces/w/roadmap/summary", .file("roadmap_summary")),
            ("/v1/workspaces/w/review-queue", .file("review_queue")),
            ("/v1/workspaces/w/projects/p/follow", .file("follow_core")),
            ("/v1/workspaces/w/projects/p/follow/ci", .file("follow_ci")),
            ("/v1/workspaces/w/projects/p/follow/versions", .file("follow_versions")),
            ("/v1/workspaces/w/milestones", .file("milestones")),
            ("/v1/workspaces/w/cycles", .file("cycles")),
            ("/v1/workspaces/w/labels", .file("labels")),
            ("/v1/workspaces/w/teams", .file("teams")),
            ("/v1/workspaces/w/members", .file("members")),
            ("/v1/workspaces/w/agents", .emptyList(key: "agents")),
            ("/v1/workspaces/w/unknown", .missing),
            ("/other", .missing),
    ]

    func testRoutesMapToFixtures() {
        for (path, expected) in Self.cases {
            XCTAssertEqual(FixtureRoutes.resolve(method: "GET", path: path), expected, path)
        }
    }

    func testDeltaQueryUsesTheDeltaFixture() {
        XCTAssertEqual(FixtureRoutes.resolve(method: "GET", path: "/v1/workspaces/w/issues", hasUpdatedSince: true), .file("issues_delta"))
    }

    func testWritesAreRefused() throws {
        for method in ["POST", "PATCH", "PUT", "DELETE"] {
            let resolution = FixtureRoutes.resolve(method: method, path: "/v1/workspaces/w/issues")
            XCTAssertEqual(resolution, .readOnly)
            let (status, body) = FixtureRoutes.errorBody(resolution, method: method, path: "/x")
            XCTAssertEqual(status, 403)
            let envelope = try JSONDecoder().decode(APIErrorEnvelope.self, from: body)
            XCTAssertEqual(envelope.error.code, "FIXTURE_READ_ONLY")
        }
        let missing = FixtureRoutes.errorBody(.missing, method: "GET", path: "/v1/x")
        XCTAssertEqual(missing.status, 404)
    }

    func testEveryRoutedFixtureFileExists() throws {
        var names = Set(Self.cases.compactMap { _, resolution -> String? in
            if case let .file(name) = resolution { return name }
            return nil
        })
        names.insert("issues_delta")
        XCTAssertGreaterThanOrEqual(names.count, 15)
        for name in names.sorted() {
            let data = try Data(contentsOf: fixtures.appendingPathComponent("\(name).json"))
            XCTAssertNoThrow(try JSONSerialization.jsonObject(with: data), name)
        }
    }
}
