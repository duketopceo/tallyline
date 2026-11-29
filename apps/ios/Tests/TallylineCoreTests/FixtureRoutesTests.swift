import Foundation
import XCTest
@testable import TallylineCore

/// Fixture mode answers from the bundled contract fixtures; this checks the
/// routing and that every named fixture exists and decodes where it has a model.
final class FixtureRoutesTests: XCTestCase {
    private var fixtures: URL {
        URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
    }

    func testRoutesMapToFixtures() {
        let cases: [(String, FixtureRoutes.Resolution)] = [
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
            ("/v1/workspaces/w/agents", .emptyList(key: "agents")),
            ("/v1/workspaces/w/unknown", .missing),
            ("/other", .missing),
        ]
        for (path, expected) in cases {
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
        let names = ["whoami", "issues_list", "issues_delta", "issue_detail", "comments_list", "projects", "roadmap_summary", "milestones", "cycles", "labels", "teams", "members", "review_queue", "follow_core", "follow_ci", "follow_versions"]
        for name in names {
            let url = fixtures.appendingPathComponent("\(name).json")
            let data = try Data(contentsOf: url)
            XCTAssertNoThrow(try JSONSerialization.jsonObject(with: data), name)
        }
    }
}
