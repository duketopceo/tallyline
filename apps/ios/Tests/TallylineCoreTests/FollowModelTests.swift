import Foundation
import XCTest
@testable import TallylineCore

/// Decodes the follow fixtures the API contract test writes
/// (apps/api src/routes/ios-contract.test.ts, IOS_FIXTURES=write).
final class FollowModelTests: XCTestCase {
    private func fixture(_ name: String) throws -> Data {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return try Data(contentsOf: dir.appendingPathComponent("\(name).json"))
    }

    private func decode<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        try APIClient.decoder.decode(T.self, from: fixture(name))
    }

    private func decode<T: Decodable>(_ type: T.Type, json: String) throws -> T {
        try APIClient.decoder.decode(T.self, from: Data(json.utf8))
    }

    func testCoreFixtureDecodes() throws {
        let core = try decode(FollowCore.self, "follow_core")
        XCTAssertFalse(core.project.id.isEmpty)
        let plan = try XCTUnwrap(core.plans.first)
        XCTAssertNotNil(plan.latestImport)
        XCTAssertEqual(plan.units.map(\.id), ["U1", "U2", "U3"])
        XCTAssertEqual(plan.units.map(\.state), [.queued, .running, .running])
        XCTAssertEqual(core.repos.first?.installationBound, true)
    }

    func testRunsArePinnedFirstWithQuestion() throws {
        let core = try decode(FollowCore.self, "follow_core")
        let first = try XCTUnwrap(core.runs.first)
        XCTAssertEqual(first.group, .pinned)
        XCTAssertEqual(first.status, .awaitingInput)
        XCTAssertNotNil(first.question)
        XCTAssertTrue(core.runs.dropFirst().allSatisfy { $0.question == nil })
        XCTAssertEqual(core.runsOutsidePlan, [])
        XCTAssertTrue(core.runs.allSatisfy { !$0.stuck })
    }

    func testPullRequestsAreGitHubLinks() throws {
        let core = try decode(FollowCore.self, "follow_core")
        let pr = try XCTUnwrap(core.pullRequests.first)
        XCTAssertTrue(pr.url.hasPrefix("https://github.com/"))
        XCTAssertEqual(pr.id, "\(pr.repo)#\(pr.number)")
        XCTAssertEqual(pr.unitId, "U3")
        XCTAssertEqual(pr.runIds.count, 1)
    }

    func testCIFixtureDecodes() throws {
        let ci = try decode(FollowCI.self, "follow_ci")
        XCTAssertEqual(ci.state, .ok)
        XCTAssertNil(ci.asOf)
        XCTAssertEqual(ci.items.first?.state, .passing)
        XCTAssertNil(ci.items.first?.reason)
    }

    func testVersionsFixtureDecodes() throws {
        let versions = try decode(FollowVersions.self, "follow_versions")
        XCTAssertEqual(versions.state, .ok)
        XCTAssertEqual(versions.items.first?.series, "v")
        XCTAssertTrue(versions.items.allSatisfy { $0.url.hasPrefix("https://github.com/") })
    }

    func testHyphenatedStatesDecode() throws {
        let ci = try decode(FollowCI.self, json: """
        {"state":"no-repo","asOf":null,"items":[{"repo":"a/b","number":1,"state":"no-checks","reason":null,"asOf":null},
        {"repo":"a/b","number":2,"state":"unavailable","reason":"permission","asOf":"2026-01-05T10:00:00.000Z"}],"message":null}
        """)
        XCTAssertEqual(ci.state, .noRepo)
        XCTAssertEqual(ci.items.map(\.state), [.noChecks, .unavailable])
        XCTAssertEqual(ci.items.last?.reason, "permission")
        XCTAssertNotNil(ci.items.last?.asOf)
    }

    func testUnitStatesDecodeIncludingTheTwoExtraStates() throws {
        for (raw, state) in [("not_imported", FollowUnitState.notImported), ("removed_from_plan", .removedFromPlan), ("in_review", .inReview), ("dropped", .dropped)] {
            let unit = try decode(FollowUnit.self, json: """
            {"id":"U1","title":"t","state":"\(raw)","issueKey":null,"phase":null,"liveRunId":null,"movedTo":"Other"}
            """)
            XCTAssertEqual(unit.state, state)
            XCTAssertEqual(unit.movedTo, "Other")
        }
    }

    func testUnknownServerValueDoesNotBlankTheScreen() throws {
        let unit = try decode(FollowUnit.self, json: """
        {"id":"U1","title":"t","state":"paused_by_owner","issueKey":null,"phase":null,"liveRunId":null,"movedTo":null}
        """)
        XCTAssertEqual(unit.state, .unknown)
    }

    func testVersionWithoutDateDecodes() throws {
        let v = try decode(FollowVersions.self, json: """
        {"state":"ok","asOf":null,"items":[{"repo":"a/b","tag":"v0.8.0","series":"v","publishedAt":null,"notes":"","url":"https://github.com/a/b/releases/tag/v0.8.0"}],"message":null}
        """)
        XCTAssertNil(v.items.first?.publishedAt)
    }
}
