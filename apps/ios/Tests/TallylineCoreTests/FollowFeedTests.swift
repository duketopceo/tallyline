import Foundation
import XCTest
@testable import TallylineCore

/// Grouping, ordering, labels and offline behaviour of the Follow screen
/// (DESIGN.md "Run grouping", "Status table", "Live updates and freshness").
final class FollowFeedTests: XCTestCase {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    // MARK: Builders

    private func fixture(_ name: String) throws -> Data {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return try Data(contentsOf: dir.appendingPathComponent("\(name).json"))
    }

    private func decode<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        try APIClient.decoder.decode(T.self, from: fixture(name))
    }

    private func at(_ seconds: TimeInterval) -> String { "\"\(APIDate.format(now.addingTimeInterval(seconds)))\"" }

    private func run(
        _ id: String, _ status: String, plan: String? = "a.md", unit: String? = "U1",
        start: TimeInterval = -600, last: TimeInterval = -60, end: TimeInterval? = nil,
        stuck: Bool = false, question: String? = nil
    ) -> String {
        let group = ["awaitingInput": "pinned", "pending": "live", "active": "live", "stopping": "live"][status] ?? "recent"
        return """
        {"id":"\(id)","status":"\(status)","agentName":"builder","issueKey":"K-\(id)","issueTitle":"t","planPath":\(plan.map { "\"\($0)\"" } ?? "null"),
         "unitId":\(unit.map { "\"\($0)\"" } ?? "null"),"startedAt":\(at(start)),"lastActivityAt":\(at(last)),"endedAt":\(end.map(at) ?? "null"),
         "group":"\(group)","stuck":\(stuck),"question":\(question.map { "\"\($0)\"" } ?? "null")}
        """
    }

    private func core(
        runs: [String] = [], outside: [String] = [], plans: String = "[]", pulls: String = "[]",
        milestones: String = "[]", current: String? = nil, repos: String = #"[{"repo":"o/r","installationBound":true}]"#
    ) throws -> FollowCore {
        let json = """
        {"project":{"id":"p1","name":"Harbor"},"plans":\(plans),"runs":[\(runs.joined(separator: ","))],
         "runsOutsidePlan":[\(outside.map { "\"\($0)\"" }.joined(separator: ","))],"pullRequests":\(pulls),"milestones":\(milestones),
         "currentMilestoneId":\(current.map { "\"\($0)\"" } ?? "null"),"repos":\(repos),"generatedAt":\(at(0))}
        """
        return try APIClient.decoder.decode(FollowCore.self, from: Data(json.utf8))
    }

    private func plan(_ path: String, _ title: String, units: [(String, String, String)]) -> String {
        let list = units.map { #"{"id":"\#($0.0)","title":"\#($0.1)","state":"\#($0.2)","issueKey":null,"phase":null,"liveRunId":null,"movedTo":null}"# }
        return #"{"path":"\#(path)","title":"\#(title)","repo":"o/r","latestImport":null,"units":[\#(list.joined(separator: ","))]}"#
    }

    private func build(_ core: FollowCore, ci: FollowSideLoad<FollowCI> = .loading, versions: FollowSideLoad<FollowVersions> = .loading, freshness: FollowFreshness = .current, now: Date? = nil) -> FollowFeed {
        FollowFeed.build(core: core, ci: ci, versions: versions, freshness: freshness, now: now ?? self.now)
    }

    // MARK: Pinned, live and recent

    func testGroupsRunsIntoPinnedLiveAndRecent() throws {
        let core = try core(runs: [
            run("recent", "complete", end: -3_600), run("live", "active"), run("asks", "awaitingInput", question: "Keep 7 or 30 days?"), run("fresh", "pending", start: -60, last: -120),
        ], plans: "[" + plan("a.md", "A", units: [("U1", "One", "running")]) + "]")
        let feed = build(core)
        XCTAssertEqual(feed.pinned.map(\.id), ["asks"])
        XCTAssertEqual(feed.pinned.first?.run.question, "Keep 7 or 30 days?")
        let unit = try XCTUnwrap(feed.runGroups.first?.units.first)
        XCTAssertEqual(unit.runs.map(\.id), ["live", "fresh", "recent"], "live runs first (newest activity), then recent")
        XCTAssertEqual(unit.runs.map(\.isLive), [true, true, false])
    }

    func testAPinnedRunNeverAppearsInItsGroup() throws {
        let core = try core(runs: [run("asks", "awaitingInput"), run("live", "active")], plans: "[" + plan("a.md", "A", units: [("U1", "One", "running")]) + "]")
        let feed = build(core)
        XCTAssertEqual(feed.pinned.map(\.id), ["asks"])
        let grouped = feed.runGroups.flatMap { $0.units.flatMap(\.runs) + $0.runs }.map(\.id)
        XCTAssertEqual(grouped, ["live"])
    }

    func testPinnedRunStaysWhateverItsAgeAndLiveRunsStayListed() throws {
        let core = try core(runs: [run("old-ask", "awaitingInput", start: -9 * 86_400, last: -9 * 86_400), run("old-live", "active", start: -3 * 86_400, last: -2 * 86_400)])
        let feed = build(core)
        XCTAssertEqual(feed.pinned.map(\.id), ["old-ask"])
        XCTAssertEqual(feed.liveRunCount, 1)
    }

    func testEndedRunsOlderThanADayAreNotListed() throws {
        let core = try core(runs: [
            run("in", "complete", start: -86_000, last: -80_000, end: -80_000),
            run("out", "error", start: -200_000, last: -100_000, end: -100_000),
            run("stale-out", "stale", start: -300_000, last: -200_000),
        ])
        let ids = build(core).runGroups.flatMap { $0.units.flatMap(\.runs) + $0.runs }.map(\.id)
        XCTAssertEqual(ids, ["in"])
    }

    func testPendingForMoreThanFifteenMinutesReadsStuck() throws {
        let core = try core(runs: [run("slow", "pending", start: -16 * 60), run("new", "pending", start: -5 * 60), run("flagged", "pending", start: -60, stuck: true)])
        let rows = build(core).runGroups.flatMap { $0.units.flatMap(\.runs) }
        let labels = Dictionary(uniqueKeysWithValues: rows.map { ($0.id, $0.badge.label) })
        XCTAssertEqual(labels["slow"], "Stuck")
        XCTAssertEqual(labels["new"], "Starting")
        XCTAssertEqual(labels["flagged"], "Stuck", "the server's own stuck flag counts")
        XCTAssertEqual(rows.first { $0.id == "slow" }?.badge.tone, .attention)
    }

    func testUnknownRunStatusFallsBackToTheServersGroup() throws {
        let json = run("odd", "hibernating").replacingOccurrences(of: "\"group\":\"recent\"", with: "\"group\":\"live\"")
        let row = try XCTUnwrap(build(core(runs: [json])).runGroups.first?.units.first?.runs.first)
        XCTAssertTrue(row.isLive)
        XCTAssertEqual(row.badge.label, "Unknown")
    }

    func testRunStatusLabelsFollowTheStatusTable() {
        let table: [(FollowRunStatus, String, FollowTone)] = [
            (.awaitingInput, "Needs input", .urgent), (.active, "Live", .healthy), (.pending, "Starting", .neutral),
            (.stopping, "Stopping", .attention), (.complete, "Complete", .healthy), (.error, "Failed", .urgent), (.stale, "Stale", .attention),
        ]
        for (status, label, tone) in table {
            XCTAssertEqual(FollowBadges.run(status, stuck: false), FollowBadge(label, tone), "\(status)")
        }
    }

    // MARK: Plan grouping

    func testRunsGroupByPlanThenUnitAndGroupsWithLiveRunsComeFirst() throws {
        let plans = "[" + [plan("a.md", "Alpha", units: [("U1", "One", "running"), ("U2", "Two", "queued")]), plan("b.md", "Beta", units: [("U1", "Uno", "running")])].joined(separator: ",") + "]"
        let core = try core(runs: [
            run("a-done", "complete", plan: "a.md", unit: "U1", end: -100),
            run("b-live", "active", plan: "b.md", unit: "U1", last: -300),
            run("a-live", "active", plan: "a.md", unit: "U2", last: -200),
            run("a-live-2", "active", plan: "a.md", unit: "U1", last: -50),
        ], plans: plans)
        let groups = build(core).runGroups
        XCTAssertEqual(groups.map(\.title), ["Alpha", "Beta"], "newest activity inside live groups: Alpha has -50")
        XCTAssertEqual(groups.first?.path, "a.md")
        XCTAssertEqual(groups.first?.units.map(\.title), ["U1 One", "U2 Two"])
        XCTAssertEqual(groups.first?.units.first?.runs.map(\.id), ["a-live-2", "a-done"])
    }

    func testAGroupWithoutALiveRunSortsAfterOneWithALiveRun() throws {
        let plans = "[" + [plan("a.md", "Alpha", units: [("U1", "One", "done")]), plan("b.md", "Beta", units: [("U1", "Uno", "running")])].joined(separator: ",") + "]"
        let core = try core(runs: [run("a-ended", "complete", plan: "a.md", last: -10, end: -10), run("b-live", "active", plan: "b.md", last: -5_000)], plans: plans)
        XCTAssertEqual(build(core).runGroups.map(\.title), ["Beta", "Alpha"])
    }

    func testRunsOutsideAPlanComeLastWhateverTheirActivity() throws {
        let plans = "[" + plan("a.md", "Alpha", units: [("U1", "One", "running")]) + "]"
        let core = try core(runs: [
            run("loose", "active", plan: nil, unit: nil, last: -1),
            run("planned", "complete", plan: "a.md", last: -9_000, end: -9_000),
        ], outside: ["loose"], plans: plans)
        let groups = build(core).runGroups
        XCTAssertEqual(groups.map(\.title), ["Alpha", "Runs outside a plan"])
        XCTAssertTrue(groups.last?.isOutsidePlan ?? false)
        XCTAssertNil(groups.last?.path)
        XCTAssertEqual(groups.last?.runs.map(\.id), ["loose"])
    }

    func testARunTheServerListsAsOutsideIsOutsideEvenWithAPlanPath() throws {
        let core = try core(runs: [run("moved", "active", plan: "gone.md", unit: "U9")], outside: ["moved"])
        XCTAssertEqual(build(core).runGroups.map(\.title), ["Runs outside a plan"])
    }

    func testAPlanRunWithNoUnitSitsDirectlyUnderThePlan() throws {
        let core = try core(runs: [run("r", "active", plan: "a.md", unit: nil)], plans: "[" + plan("a.md", "Alpha", units: [("U1", "One", "running")]) + "]")
        let group = try XCTUnwrap(build(core).runGroups.first)
        XCTAssertEqual(group.runs.map(\.id), ["r"])
        XCTAssertTrue(group.units.isEmpty)
        XCTAssertEqual(group.runCount, 1)
    }

    func testAnUnmatchedPlanPathTitlesTheGroupWithThePath() throws {
        let core = try core(runs: [run("r", "active", plan: "docs/plans/x.md", unit: "U1")])
        XCTAssertEqual(build(core).runGroups.first?.title, "docs/plans/x.md")
    }

    func testDurationRunsToNowForLiveAndToTheEndForEndedRuns() throws {
        let core = try core(runs: [run("live", "active", start: -3_725), run("done", "complete", start: -3_000, last: -1_000, end: -1_000)])
        let rows = build(core).runGroups.flatMap { $0.units.flatMap(\.runs) }
        XCTAssertEqual(rows.first { $0.id == "live" }?.durationText, "1h 2m")
        XCTAssertEqual(rows.first { $0.id == "done" }?.durationText, "33m")
    }

    // MARK: Plans

    func testUnitsKeepPlanOrderAndRemovedUnitsSinkToTheEnd() throws {
        let core = try core(plans: "[" + plan("a.md", "Alpha", units: [("U10", "Ten", "queued"), ("U2", "Two", "removed_from_plan"), ("U1", "One", "done"), ("U3", "Three", "not_imported")]) + "]")
        let section = try XCTUnwrap(build(core).plans.first)
        XCTAssertEqual(section.units.map(\.unit.id), ["U10", "U1", "U3", "U2"])
        XCTAssertEqual(section.units.map(\.badge.label), ["Queued", "Done", "Not imported", "Removed from plan"])
        XCTAssertEqual(section.doneCount, 1)
    }

    func testUnitMovedToAnotherProjectAppendsTheProjectToTheLabel() {
        XCTAssertEqual(FollowBadges.unit(.queued, movedTo: "Harbor").label, "Queued, moved to Harbor")
        XCTAssertEqual(FollowBadges.unit(.done, movedTo: nil).label, "Done")
        XCTAssertEqual(FollowBadges.unit(.running).tone, .attention)
        XCTAssertEqual(FollowBadges.unit(.done).tone, .healthy)
    }

    func testUnitLabelAndImportSha() throws {
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let section = try XCTUnwrap(build(busy).plans.first)
        XCTAssertEqual(section.importSha, "abc1234")
        XCTAssertEqual(section.units.first?.label, "U1 Export schema")
        XCTAssertNil(try build(core(plans: "[" + plan("a.md", "A", units: []) + "]")).plans.first?.importSha, "a plan with no import record has no sha")
    }

    // MARK: Pull requests and CI

    private func pulls(_ specs: [(Int, String)]) -> String {
        "[" + specs.map { #"{"repo":"o/r","number":\#($0.0),"title":"t","state":"\#($0.1)","url":"https://github.com/o/r/pull/\#($0.0)","unitId":null,"runIds":[]}"# }.joined(separator: ",") + "]"
    }

    private func ciJSON(_ state: String, items: [(Int, String, String?, String?)] = [], message: String? = nil) throws -> FollowCI {
        let list = items.map { #"{"repo":"o/r","number":\#($0.0),"state":"\#($0.1)","reason":\#($0.2.map { "\"\($0)\"" } ?? "null"),"asOf":\#($0.3 ?? "null")}"# }
        let json = #"{"state":"\#(state)","asOf":null,"items":[\#(list.joined(separator: ","))],"message":\#(message.map { "\"\($0)\"" } ?? "null")}"#
        return try APIClient.decoder.decode(FollowCI.self, from: Data(json.utf8))
    }

    func testOpenPullRequestsComeFirstNewestNumberFirst() throws {
        let core = try core(pulls: pulls([(5, "merged"), (3, "open"), (9, "open"), (7, "closed")]))
        XCTAssertEqual(build(core).pullRequests.map(\.pr.number), [9, 3, 7, 5])
    }

    func testCIBadgesFollowTheStatusTable() throws {
        let core = try core(pulls: pulls([(1, "open"), (2, "open"), (3, "open"), (4, "open"), (5, "open"), (6, "open"), (7, "open")]))
        let ci = try ciJSON("ok", items: [(1, "passing", nil, nil), (2, "failing", nil, nil), (3, "pending", nil, nil), (4, "no-checks", nil, nil), (5, "unavailable", "permission", nil), (6, "error", nil, nil)])
        let badges = Dictionary(uniqueKeysWithValues: build(core, ci: .loaded(ci)).pullRequests.map { ($0.pr.number, $0.ci) })
        XCTAssertEqual(badges[1], .badge(FollowBadge("Passing", .healthy)))
        XCTAssertEqual(badges[2], .badge(FollowBadge("Failing", .urgent)))
        XCTAssertEqual(badges[3], .badge(FollowBadge("Pending", .attention)))
        XCTAssertEqual(badges[4], .badge(FollowBadge("No checks", .neutral)))
        XCTAssertEqual(badges[5], .badge(FollowBadge("CI unavailable \u{2014} permission", .neutral)), "AE2")
        XCTAssertEqual(badges[6], .badge(FollowBadge("CI error", .attention)))
        XCTAssertEqual(badges[7], .badge(FollowBadge("No checks", .neutral)), "a PR the CI read does not list")
    }

    func testRateLimitedCIKeepsItsColourAndAddsAsOf() throws {
        let core = try core(pulls: pulls([(1, "open")]))
        let cached = APIDate.format(now.addingTimeInterval(-300))
        let ci = try ciJSON("ok", items: [(1, "failing", nil, "\"\(cached)\"")])
        guard case let .badge(badge)? = build(core, ci: .loaded(ci)).pullRequests.first?.ci else { return XCTFail("expected a badge") }
        XCTAssertEqual(badge.tone, .urgent)
        XCTAssertNotNil(badge.asOf)
        XCTAssertEqual(badge.text(time: { _ in "12:04" }), "Failing as of 12:04")
    }

    func testCILoadsAndFailsOnItsOwn() throws {
        let core = try core(runs: [run("live", "active")], pulls: pulls([(1, "open")]), milestones: #"[{"id":"m","title":"P1","targetDate":null,"progress":{"done":1,"total":2}}]"#)
        let loading = build(core, ci: .loading)
        XCTAssertEqual(loading.pullRequests.first?.ci, .loading)
        let failed = build(core, ci: .failed("GitHub did not answer."), versions: .failed("GitHub did not answer."))
        XCTAssertEqual(failed.pullRequests.first?.ci, .failed("GitHub did not answer."))
        XCTAssertEqual(failed.versions, .failed("GitHub did not answer."))
        // R5: a GitHub failure never touches runs, PRs, plans or the phase
        XCTAssertEqual(failed.liveRunCount, loading.liveRunCount)
        XCTAssertEqual(failed.pullRequests.map(\.pr.number), [1])
        XCTAssertNotNil(failed.phase)
        let errored = build(core, ci: .loaded(try ciJSON("error", message: "GitHub is down.")))
        XCTAssertEqual(errored.pullRequests.first?.ci, .failed("GitHub is down."))
    }

    // MARK: Offline (AE5)

    func testOfflineFeedKeepsTheSnapshotMarkedAsOfWithOfflineCIAndVersions() throws {
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let ci = try decode(FollowCI.self, "follow_ci_busy")
        let versions = try decode(FollowVersions.self, "follow_versions")
        let snapshot = FollowSnapshot(core: busy, ci: ci, versions: versions, savedAt: busy.generatedAt)
        let days = now.addingTimeInterval(4 * 86_400)
        let feed = snapshot.feed(freshness: .offline, now: days)
        XCTAssertEqual(feed.asOf, busy.generatedAt)
        XCTAssertTrue(feed.isOffline)
        XCTAssertFalse(feed.allowsWrites)
        XCTAssertEqual(feed.offlineLabel(time: { _ in "17:20" }), "Offline, as of 17:20")
        XCTAssertEqual(feed.versions, .offline)
        XCTAssertTrue(feed.pullRequests.allSatisfy { $0.ci == .badge(FollowBadges.offline) })
        XCTAssertEqual(feed.pinned.map(\.run.issueKey), ["IOS-4"], "the pinned run still shows")
        XCTAssertFalse(feed.runGroups.isEmpty, "recent runs are judged at snapshot time, not four days later")
        XCTAssertNil(feed.staleBannerText())
    }

    func testTheSameSnapshotShownOnlineHidesRunsThatEndedMoreThanADayAgo() throws {
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let later = busy.generatedAt.addingTimeInterval(2 * 86_400)
        let feed = FollowFeed.build(core: busy, ci: .loading, versions: .loading, freshness: .current, now: later)
        let ended = feed.runGroups.flatMap { $0.units.flatMap(\.runs) + $0.runs }.filter { !$0.isLive }
        XCTAssertTrue(ended.isEmpty)
    }

    func testAStaleFeedKeepsRowsAndExplainsInABanner() throws {
        let core = try core(runs: [run("live", "active")])
        let feed = build(core, freshness: .stale(reason: "The server is busy."))
        XCTAssertEqual(feed.staleReason, "The server is busy.")
        XCTAssertEqual(feed.staleBannerText(time: { _ in "12:04" }), "Couldn't refresh. Showing data from 12:04.")
        XCTAssertEqual(feed.liveRunCount, 1)
        XCTAssertTrue(feed.allowsWrites)
    }

    func testFailuresClassifyAsOfflineOrServer() {
        XCTAssertEqual(FollowFailure.classify(URLError(.notConnectedToInternet)), .offline)
        XCTAssertEqual(FollowFailure.classify(APIClientError.transport("The Internet connection appears to be offline.")), .offline)
        XCTAssertEqual(FollowFailure.classify(APIClientError.http(500, code: "X", message: "Database is busy.")), .server("Database is busy."))
        XCTAssertEqual(FollowFailure.classify(APIClientError.http(403, code: nil, message: nil)), .server("You do not have access to this project."))
        XCTAssertEqual(FollowFailure.classify(APIClientError.http(502, code: nil, message: "")), .server("The server could not answer (502)."))
        if case .server = FollowFailure.classify(APIClientError.decoding("x")) {} else { XCTFail("decoding is a server failure") }
    }

    // MARK: No repo (AE6)

    func testNoBoundRepoReplacesCIAndVersions() throws {
        XCTAssertTrue(build(try core(repos: "[]")).noRepoBound)
        XCTAssertFalse(build(try core()).noRepoBound)
        let noRepoCI = try ciJSON("no-repo")
        XCTAssertTrue(build(try core(), ci: .loaded(noRepoCI)).noRepoBound)
    }

    // MARK: Phase and versions

    private let phases = #"[{"id":"a","title":"One","targetDate":"2026-01-01","progress":{"done":2,"total":2}},{"id":"b","title":"Two","targetDate":"2026-02-01","progress":{"done":1,"total":4}},{"id":"c","title":"Three","targetDate":null,"progress":{"done":0,"total":3}}]"#

    func testPhaseIsTheServersCurrentMilestoneElseTheFirstIncomplete() throws {
        let named = try XCTUnwrap(build(core(milestones: phases, current: "c")).phase)
        XCTAssertEqual(named.milestone.id, "c")
        XCTAssertEqual(named.totalPhases, 3)
        XCTAssertEqual(named.completedPhases, 1)
        let derived = try XCTUnwrap(build(core(milestones: phases)).phase)
        XCTAssertEqual(derived.milestone.id, "b")
        XCTAssertEqual(derived.progressText, "1/4")
        XCTAssertEqual(derived.fraction, 0.25, accuracy: 0.001)
        XCTAssertFalse(derived.isComplete)
    }

    func testPhaseFallsBackToTheLastWhenAllAreCompleteAndIsNilWithNone() throws {
        let done = #"[{"id":"a","title":"One","targetDate":null,"progress":{"done":2,"total":2}},{"id":"z","title":"Last","targetDate":null,"progress":{"done":1,"total":1}}]"#
        let phase = try XCTUnwrap(build(core(milestones: done)).phase)
        XCTAssertEqual(phase.milestone.id, "z")
        XCTAssertTrue(phase.isComplete)
        XCTAssertNil(build(try core()).phase)
    }

    func testVersionsPanelStates() throws {
        let core = try core()
        XCTAssertEqual(build(core, versions: .loading).versions, .loading)
        XCTAssertEqual(build(core, versions: .failed("No answer.")).versions, .failed("No answer."))
        let empty = try decode(FollowVersions.self, "follow_versions_empty")
        XCTAssertEqual(build(core, versions: .loaded(empty)).versions, .empty)
        let full = try decode(FollowVersions.self, "follow_versions")
        guard case let .items(items, _) = build(core, versions: .loaded(full)).versions else { return XCTFail("expected versions") }
        XCTAssertEqual(items.first?.tag, "v0.9.2")
        XCTAssertLessThanOrEqual(items.count, FollowFeed.versionLimit)
    }

    func testVersionsPanelIsCappedAtFive() throws {
        let one = #"{"repo":"o/r","tag":"v1.0.#","series":"v","publishedAt":null,"notes":"","url":"https://github.com/o/r/releases/tag/x"}"#
        let items = (0..<8).map { one.replacingOccurrences(of: "#", with: "\($0)") }.joined(separator: ",")
        let versions = try APIClient.decoder.decode(FollowVersions.self, from: Data(#"{"state":"ok","asOf":null,"items":[\#(items)],"message":null}"#.utf8))
        guard case let .items(shown, _) = build(try core(), versions: .loaded(versions)).versions else { return XCTFail("expected versions") }
        XCTAssertEqual(shown.count, 5)
    }

    // MARK: Empty

    func testEmptyProjectHasNoRunsPlansOrPullRequests() throws {
        let empty = try decode(FollowCore.self, "follow_core_empty")
        let feed = build(empty, ci: .loaded(try decode(FollowCI.self, "follow_ci_empty")), versions: .loaded(try decode(FollowVersions.self, "follow_versions_empty")))
        XCTAssertFalse(feed.hasRuns)
        XCTAssertTrue(feed.plans.isEmpty)
        XCTAssertTrue(feed.pullRequests.isEmpty)
        XCTAssertNil(feed.phase)
        XCTAssertEqual(feed.versions, .empty)
        XCTAssertFalse(feed.noRepoBound)
    }

    // MARK: Contract fixtures

    func testTheContractFixtureGroupsAsThePinnedRunThenTheLiveOne() throws {
        let core = try decode(FollowCore.self, "follow_core")
        let feed = FollowFeed.build(core: core, ci: .loaded(try decode(FollowCI.self, "follow_ci")), versions: .loading, freshness: .current, now: core.generatedAt)
        XCTAssertEqual(feed.pinned.first?.run.question, "Keep failed rows for 7 or 30 days?")
        XCTAssertEqual(feed.runGroups.first?.units.map(\.unitId), ["U2"])
        XCTAssertEqual(feed.pullRequests.first?.ci, .badge(FollowBadge("Passing", .healthy)))
    }

    func testTheBusyFixtureShowsEveryState() throws {
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let feed = FollowFeed.build(core: busy, ci: .loaded(try decode(FollowCI.self, "follow_ci_busy")), versions: .loaded(try decode(FollowVersions.self, "follow_versions")), freshness: .current, now: busy.generatedAt)
        XCTAssertEqual(feed.pinned.count, 1)
        XCTAssertEqual(feed.runGroups.map(\.title), ["Ledger export", "Statement import", "Runs outside a plan"])
        let labels = Set(feed.runGroups.flatMap { $0.units.flatMap(\.runs) + $0.runs }.map(\.badge.label))
        XCTAssertTrue(labels.isSuperset(of: ["Live", "Stuck", "Complete", "Failed"]), "\(labels)")
        XCTAssertEqual(feed.phase?.milestone.title, "Phase 2: export")
        XCTAssertEqual(feed.pullRequests.map(\.pr.number), [120, 118, 117])
    }

    // MARK: Selection

    func testSelectionMatchesTheWebValue() {
        XCTAssertEqual(FollowSelection.run("abc").formatted, "run:abc")
        XCTAssertEqual(FollowSelection.pr(repo: "o/r", number: 4).formatted, "pr:o/r#4")
        XCTAssertEqual(FollowSelection.unit(planPath: "docs/plans/x y.md", unitId: "U2").formatted, "unit:docs%2Fplans%2Fx%20y.md:U2")
    }

    func testSelectionRoundTripsAndRejectsGarbage() {
        for selection in [FollowSelection.run("r-1"), .pr(repo: "acme/harbor-ledger", number: 118), .unit(planPath: "docs/plans/a b.md", unitId: "U10")] {
            XCTAssertEqual(FollowSelection.parse(selection.formatted), selection)
        }
        for bad in [nil, "", "run:", "unit:only", "unit::U1", "pr:o/r", "pr:o#1", "pr:a/b/c#1", "tab:1", "pr:o/r#x"] {
            XCTAssertNil(FollowSelection.parse(bad), bad ?? "nil")
        }
    }

    func testAGoneSelectionIsReportedAfterARefetch() throws {
        let core = try core(runs: [run("r1", "active")], plans: "[" + plan("a.md", "A", units: [("U1", "One", "running")]) + "]", pulls: pulls([(4, "open")]))
        let feed = build(core)
        XCTAssertTrue(feed.contains(.run("r1")))
        XCTAssertTrue(feed.contains(.unit(planPath: "a.md", unitId: "U1")))
        XCTAssertTrue(feed.contains(.pr(repo: "o/r", number: 4)))
        XCTAssertFalse(feed.contains(.run("gone")))
        XCTAssertFalse(feed.contains(.unit(planPath: "a.md", unitId: "U9")))
        XCTAssertFalse(feed.contains(.pr(repo: "o/r", number: 5)))
    }

    func testDetailLookups() throws {
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let feed = FollowFeed.build(core: busy, ci: .loading, versions: .loading, freshness: .current, now: busy.generatedAt)
        let pinned = try XCTUnwrap(feed.pinned.first)
        XCTAssertEqual(feed.pullRequests(forRun: pinned.id).map(\.pr.number), [118])
        XCTAssertEqual(feed.pullRequests(forUnit: "U1", planPath: "docs/plans/ledger-export-plan.md").map(\.pr.number), [117], "U1 exists in two plans; the run names which")
        XCTAssertEqual(feed.pullRequests(forUnit: "U1", planPath: "docs/plans/statement-import-plan.md").map(\.pr.number), [120])
        XCTAssertEqual(feed.unit(forPullRequest: try XCTUnwrap(feed.pullRequest(repo: "acme-labs/harbor-ledger", number: 120)?.pr))?.unit.title, "Parser")
        XCTAssertEqual(feed.runs(forUnit: "U3", planPath: "docs/plans/ledger-export-plan.md").map(\.id), [pinned.id])
        XCTAssertEqual(feed.run(id: pinned.id)?.run.issueKey, "IOS-4")
    }

    // MARK: Snapshot store

    func testSnapshotRoundTripsThroughTheStore() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("follow-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        let store = FollowSnapshotStore(workspaceSlug: "acme", projectId: "p1", in: dir)
        XCTAssertNil(store.load())
        let busy = try decode(FollowCore.self, "follow_core_busy")
        let snapshot = FollowSnapshot(core: busy, ci: try decode(FollowCI.self, "follow_ci_busy"), versions: nil, savedAt: now)
        store.save(snapshot)
        let loaded = try XCTUnwrap(store.load())
        XCTAssertEqual(loaded.core.project, busy.project)
        XCTAssertEqual(loaded.core.runs.map(\.id), busy.runs.map(\.id))
        XCTAssertEqual(loaded.core.generatedAt.timeIntervalSince1970, busy.generatedAt.timeIntervalSince1970, accuracy: 1)
        XCTAssertEqual(loaded.ci?.items.count, 3)
        XCTAssertNil(loaded.versions)
        store.clear()
        XCTAssertNil(store.load())
    }

    func testSnapshotsAreKeptPerWorkspaceAndProject() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("follow-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        let busy = try decode(FollowCore.self, "follow_core_busy")
        FollowSnapshotStore(workspaceSlug: "acme", projectId: "p1", in: dir).save(FollowSnapshot(core: busy))
        XCTAssertNil(FollowSnapshotStore(workspaceSlug: "acme", projectId: "p2", in: dir).load())
        XCTAssertNil(FollowSnapshotStore(workspaceSlug: "other", projectId: "p1", in: dir).load())
    }

    func testSignOutDeletesEverySnapshotAndNothingElse() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("follow-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        let busy = try decode(FollowCore.self, "follow_core_busy")
        FollowSnapshotStore(workspaceSlug: "acme", projectId: "p1", in: dir).save(FollowSnapshot(core: busy))
        FollowSnapshotStore(workspaceSlug: "other", projectId: "p2", in: dir).save(FollowSnapshot(core: busy))
        let unrelated = JSONFileStore<[String]>.standard(named: "settings", in: dir)
        try unrelated.write(["keep"])

        FollowSnapshotStore.deleteAll(in: dir)

        XCTAssertNil(FollowSnapshotStore(workspaceSlug: "acme", projectId: "p1", in: dir).load())
        XCTAssertNil(FollowSnapshotStore(workspaceSlug: "other", projectId: "p2", in: dir).load())
        XCTAssertEqual(try unrelated.read(), ["keep"])
    }

    func testSnapshotFileNamesAreSafe() {
        let name = FollowSnapshotStore.fileName(workspaceSlug: "../etc", projectId: "a/b c")
        XCTAssertEqual(name, "follow-___etc-a_b_c")
        XCTAssertFalse(name.contains("/"))
    }

    func testACorruptSnapshotReadsAsNone() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("follow-\(UUID().uuidString)")
        defer { try? FileManager.default.removeItem(at: dir) }
        let file = StorageRoot.folder(in: dir).appendingPathComponent("\(FollowSnapshotStore.fileName(workspaceSlug: "w", projectId: "p")).json")
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data("not json".utf8).write(to: file)
        XCTAssertNil(FollowSnapshotStore(workspaceSlug: "w", projectId: "p", in: dir).load())
    }

    // MARK: Formatting

    func testDurationAndAgoFormats() {
        XCTAssertEqual(FollowFormat.duration(0), "0s")
        XCTAssertEqual(FollowFormat.duration(59), "59s")
        XCTAssertEqual(FollowFormat.duration(60), "1m")
        XCTAssertEqual(FollowFormat.duration(3_600), "1h")
        XCTAssertEqual(FollowFormat.duration(3_660), "1h 1m")
        XCTAssertEqual(FollowFormat.duration(90_000), "1d 1h")
        XCTAssertEqual(FollowFormat.duration(-5), "0s")
        XCTAssertEqual(FollowFormat.ago(now.addingTimeInterval(-2), now: now), "just now")
        XCTAssertEqual(FollowFormat.ago(now.addingTimeInterval(-42), now: now), "42s ago")
        XCTAssertEqual(FollowFormat.ago(now.addingTimeInterval(-7_500), now: now), "2h ago")
    }

    // MARK: Following list (portfolio counts)

    func testPortfolioRunCountsDecodeFromTheContractFixture() throws {
        let runs = try decode(PortfolioRuns.self, "portfolio")
        let first = try XCTUnwrap(runs.projects.first)
        XCTAssertEqual(first.waitingRuns, 1)
        XCTAssertEqual(first.liveRuns, 2)
        XCTAssertEqual(runs.byProject[first.id], first)
    }

    func testFollowingListPutsWaitingThenLiveProjectsFirst() {
        let projects = [Project(id: "idle", name: "Idle", status: "started"), Project(id: "live", name: "Live", status: "started"), Project(id: "waits", name: "Waits", status: "started"), Project(id: "alpha", name: "Alpha", status: "started")]
        let runs = ["live": PortfolioProjectRuns(id: "live", liveRuns: 2, waitingRuns: 0), "waits": PortfolioProjectRuns(id: "waits", liveRuns: 1, waitingRuns: 1)]
        let cards = HomeOverview.cards(projects: projects, summary: nil, fetchedAt: nil, runs: runs, now: now)
        XCTAssertEqual(cards.map(\.id), ["waits", "live", "alpha", "idle"])
        XCTAssertEqual(cards.first?.waitingRuns, 1)
        XCTAssertTrue(cards.first?.accessibilityLabel().hasPrefix("Waits, 1 waiting for input, 1 live") ?? false)
    }

    func testProjectsWithoutRunCountsReadZero() {
        let cards = HomeOverview.cards(projects: [Project(id: "p", name: "P", status: "started")], summary: nil, fetchedAt: nil, now: now)
        XCTAssertEqual(cards.first?.liveRuns, 0)
        XCTAssertEqual(cards.first?.waitingRuns, 0)
    }

    // MARK: Fixture routes

    func testFollowVariantsRouteToTheirFixtures() {
        func file(_ v: FixtureRoutes.FollowVariant, _ suffix: String, prior: Int = 0) -> FixtureRoutes.Resolution {
            FixtureRoutes.resolve(method: "GET", path: "/v1/workspaces/w/projects/p/follow\(suffix)", follow: v, priorRequests: prior)
        }
        XCTAssertEqual(file(.standard, ""), .file("follow_core"))
        XCTAssertEqual(file(.busy, ""), .file("follow_core_busy"))
        XCTAssertEqual(file(.busy, "/ci"), .file("follow_ci_busy"))
        XCTAssertEqual(file(.busy, "/versions"), .file("follow_versions"))
        XCTAssertEqual(file(.empty, ""), .file("follow_core_empty"))
        XCTAssertEqual(file(.empty, "/ci"), .file("follow_ci_empty"))
        XCTAssertEqual(file(.empty, "/versions"), .file("follow_versions_empty"))
        XCTAssertEqual(file(.error, ""), .serverError)
        XCTAssertEqual(file(.error, "/ci"), .serverError)
        XCTAssertEqual(file(.offline, ""), .file("follow_core_busy"))
        XCTAssertEqual(file(.offline, "", prior: 1), .unreachable)
        XCTAssertEqual(file(.offline, "/versions", prior: 3), .unreachable)
        XCTAssertEqual(file(.stale, ""), .file("follow_core_busy"))
        XCTAssertEqual(file(.stale, "/ci", prior: 2), .serverError)
        XCTAssertEqual(file(.busy, "/other"), .missing)
        XCTAssertEqual(FixtureRoutes.resolve(method: "GET", path: "/v1/workspaces/w/portfolio"), .file("portfolio"))
    }

    func testServerErrorBodyIsAnAPIErrorWithAReason() throws {
        let (status, body) = FixtureRoutes.errorBody(.serverError, method: "GET", path: "/x")
        XCTAssertEqual(status, 500)
        let envelope = try JSONDecoder().decode(APIErrorEnvelope.self, from: body)
        XCTAssertFalse(envelope.error.message.isEmpty)
    }

    func testEveryFollowVariantFixtureExistsAndDecodes() throws {
        for name in ["follow_core_busy", "follow_core_empty"] { _ = try decode(FollowCore.self, name) }
        for name in ["follow_ci_busy", "follow_ci_empty"] { _ = try decode(FollowCI.self, name) }
        _ = try decode(FollowVersions.self, "follow_versions_empty")
    }
}

extension FollowFeedTests {
    func testRowSpeechReadsAsOneSentence() throws {
        let busy = try JSONDecoder.followFixture(FollowCore.self, "follow_core_busy")
        let ci = try JSONDecoder.followFixture(FollowCI.self, "follow_ci_busy")
        let at = busy.generatedAt.addingTimeInterval(60)
        let feed = FollowFeed.build(core: busy, ci: .loaded(ci), versions: .loading, freshness: .current, now: at)
        let pinned = try XCTUnwrap(feed.pinned.first)
        XCTAssertEqual(pinned.speech(now: at), "Needs input, builder on IOS-4, asks: Keep failed rows for 7 or 30 days?, last activity 6m ago, waiting 41m")
        XCTAssertEqual(feed.plans.first?.units[1].speech, "U2 CSV writer, Running")
        let failing = try XCTUnwrap(feed.pullRequests.first { $0.pr.number == 118 })
        XCTAssertEqual(failing.speech(time: { _ in "12:04" }), "#118 feat(export): reconciliation job, Open, Failing")
    }
}

extension JSONDecoder {
    static func followFixture<T: Decodable>(_ type: T.Type, _ name: String) throws -> T {
        let dir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")
        return try APIClient.decoder.decode(T.self, from: Data(contentsOf: dir.appendingPathComponent("\(name).json")))
    }
}

extension FollowFeedTests {
    func testAnAmbiguousUnitIdWithNoRunResolvesToNoPlan() throws {
        let plans = "[" + [plan("a.md", "A", units: [("U1", "One", "running")]), plan("b.md", "B", units: [("U1", "Uno", "running")])].joined(separator: ",") + "]"
        let pulls = #"[{"repo":"o/r","number":1,"title":"t","state":"open","url":"https://github.com/o/r/pull/1","unitId":"U1","runIds":[]}]"#
        let feed = FollowFeed.build(core: try core(plans: plans, pulls: pulls), ci: .loading, versions: .loading, freshness: .current, now: now)
        let pr = try XCTUnwrap(feed.pullRequests.first?.pr)
        XCTAssertNil(feed.planPath(for: pr))
        XCTAssertNil(feed.unit(forPullRequest: pr))
        let single = FollowFeed.build(core: try core(plans: "[" + plan("a.md", "A", units: [("U1", "One", "running")]) + "]", pulls: pulls), ci: .loading, versions: .loading, freshness: .current, now: now)
        XCTAssertEqual(single.planPath(for: try XCTUnwrap(single.pullRequests.first?.pr)), "a.md")
    }
}
