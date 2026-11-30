import Foundation

// The Follow screen's grouping logic (DESIGN.md "The Follow Screen"). Pure
// Foundation, so it builds and tests on Linux. The views render a `FollowFeed`
// and decide nothing: grouping, ordering, labels and offline state live here.

// MARK: - Badges

/// The four status colours plus neutral. A badge always carries a label, so
/// colour never carries meaning alone.
public enum FollowTone: Sendable, Equatable {
    case urgent, attention, healthy, neutral
}

/// A status label with its tone. `asOf` is set for a cached value served under
/// a rate limit: the label then reads "<label> as of <time>".
public struct FollowBadge: Equatable, Sendable {
    public let label: String
    public let tone: FollowTone
    public let asOf: Date?

    public init(_ label: String, _ tone: FollowTone, asOf: Date? = nil) {
        self.label = label
        self.tone = tone
        self.asOf = asOf
    }

    public func text(time: (Date) -> String = HomeOverview.clockTime) -> String {
        guard let asOf else { return label }
        return "\(label) as of \(time(asOf))"
    }
}

/// The status table in DESIGN.md, as code.
public enum FollowBadges {
    public static func run(_ status: FollowRunStatus, stuck: Bool) -> FollowBadge {
        switch status {
        case .awaitingInput: FollowBadge("Needs input", .urgent)
        case .active: FollowBadge("Live", .healthy)
        case .pending: stuck ? FollowBadge("Stuck", .attention) : FollowBadge("Starting", .neutral)
        case .stopping: FollowBadge("Stopping", .attention)
        case .complete: FollowBadge("Complete", .healthy)
        case .error: FollowBadge("Failed", .urgent)
        case .stale: FollowBadge("Stale", .attention)
        case .unknown: FollowBadge("Unknown", .neutral)
        }
    }

    public static func unit(_ state: FollowUnitState, movedTo: String? = nil) -> FollowBadge {
        let base: FollowBadge
        switch state {
        case .triage: base = FollowBadge("In triage", .neutral)
        case .queued: base = FollowBadge("Queued", .neutral)
        case .running: base = FollowBadge("Running", .attention)
        case .inReview: base = FollowBadge("In review", .attention)
        case .done: base = FollowBadge("Done", .healthy)
        case .dropped: base = FollowBadge("Dropped", .neutral)
        case .notImported: base = FollowBadge("Not imported", .neutral)
        case .removedFromPlan: base = FollowBadge("Removed from plan", .neutral)
        case .unknown: base = FollowBadge("Unknown", .neutral)
        }
        guard let movedTo, !movedTo.isEmpty else { return base }
        return FollowBadge("\(base.label), moved to \(movedTo)", base.tone)
    }

    public static func pull(_ state: FollowPullState) -> FollowBadge {
        switch state {
        case .open: FollowBadge("Open", .neutral)
        case .merged: FollowBadge("Merged", .neutral)
        case .closed: FollowBadge("Closed", .neutral)
        case .unknown: FollowBadge("Linked", .neutral)
        }
    }

    public static func ci(_ item: FollowCIItem) -> FollowBadge {
        switch item.state {
        case .passing: FollowBadge("Passing", .healthy, asOf: item.asOf)
        case .failing: FollowBadge("Failing", .urgent, asOf: item.asOf)
        case .pending: FollowBadge("Pending", .attention, asOf: item.asOf)
        case .noChecks: FollowBadge("No checks", .neutral, asOf: item.asOf)
        case .unavailable:
            item.reason == "permission"
                ? FollowBadge("CI unavailable \u{2014} permission", .neutral)
                : FollowBadge("CI unavailable", .neutral)
        case .error: FollowBadge("CI error", .attention)
        case .unknown: FollowBadge("Unknown", .neutral)
        }
    }

    public static let offline = FollowBadge("Offline", .neutral)
}

// MARK: - Formatting

public enum FollowFormat {
    /// "42s", "7m", "2h 5m", "1d 3h". Tabular in the UI.
    public static func duration(_ seconds: TimeInterval) -> String {
        let total = max(0, Int(seconds.rounded(.down)))
        if total < 60 { return "\(total)s" }
        let minutes = total / 60
        if minutes < 60 { return "\(minutes)m" }
        let hours = minutes / 60
        if hours < 24 {
            let rest = minutes % 60
            return rest == 0 ? "\(hours)h" : "\(hours)h \(rest)m"
        }
        let days = hours / 24
        let rest = hours % 24
        return rest == 0 ? "\(days)d" : "\(days)d \(rest)h"
    }

    /// "12s ago", "3m ago", "2h ago", "1d ago". Deterministic: the caller passes `now`.
    public static func ago(_ date: Date, now: Date) -> String {
        let seconds = Int(now.timeIntervalSince(date))
        if seconds < 5 { return "just now" }
        return "\(duration(TimeInterval(seconds)).split(separator: " ").first.map(String.init) ?? "") ago"
    }

    /// The first seven characters of a sha.
    public static func shortSha(_ sha: String) -> String { String(sha.prefix(7)) }

    /// A unit's display label: `U3 Title`.
    public static func unitLabel(id: String, title: String) -> String { "\(id) \(title)" }
}

// MARK: - Inputs

/// A read that loads on its own: CI and versions come from GitHub through
/// separate endpoints and can fail without touching the core read (R5).
public enum FollowSideLoad<Value: Sendable & Equatable>: Sendable, Equatable {
    case loading
    case loaded(Value)
    case failed(String)

    public var value: Value? {
        if case let .loaded(value) = self { return value }
        return nil
    }
}

/// How current the core read is.
public enum FollowFreshness: Equatable, Sendable {
    case current
    /// A refetch failed while the server was reachable. Rows stay, a banner shows.
    case stale(reason: String)
    /// No network: the last snapshot, read-only (AE5).
    case offline

    public var isOffline: Bool { self == .offline }
}

/// Why a Follow read failed, in the words the screen uses.
public enum FollowFailure: Equatable, Sendable {
    case offline
    case server(String)

    public static func classify(_ error: Error) -> FollowFailure {
        if error is URLError { return .offline }
        if case let APIClientError.http(status, _, message) = error {
            if let message, !message.isEmpty { return .server(message) }
            return .server(status == 403 ? "You do not have access to this project." : "The server could not answer (\(status)).")
        }
        // The client wraps every URLSession failure as `transport`: no response means the server was not reached.
        if case APIClientError.transport = error { return .offline }
        if case APIClientError.decoding = error { return .server("The server sent something this version cannot read.") }
        return .server("Something went wrong loading this project.")
    }

    public var message: String {
        switch self {
        case .offline: "You're offline."
        case let .server(message): message
        }
    }
}

// MARK: - Output

/// One run on the screen.
public struct FollowRunRow: Equatable, Identifiable, Sendable {
    public let run: FollowRun
    public let badge: FollowBadge
    public let isLive: Bool
    public let duration: TimeInterval
    public var id: String { run.id }
    public var durationText: String { FollowFormat.duration(duration) }

    /// One VoiceOver sentence: status, who and what, last activity and how long.
    public func speech(now: Date) -> String {
        let span = run.status == .awaitingInput ? "waiting \(durationText)" : (isLive ? "running for \(durationText)" : "took \(durationText)")
        var parts = [badge.label, "\(run.agentName) on \(run.issueKey)", "last activity \(FollowFormat.ago(run.lastActivityAt, now: now))", span]
        if let question = run.question, !question.isEmpty { parts.insert("asks: \(question)", at: 2) }
        return parts.joined(separator: ", ")
    }
}

/// Runs of one unit inside a plan group.
public struct FollowRunUnitGroup: Equatable, Identifiable, Sendable {
    public let unitId: String
    /// `U3 Title`.
    public let title: String
    public let runs: [FollowRunRow]
    public var id: String { unitId }
}

/// Runs of one plan, or the runs outside any plan.
public struct FollowRunGroupSection: Equatable, Identifiable, Sendable {
    public let id: String
    public let title: String
    /// The plan's source path, shown in mono. Nil for "Runs outside a plan".
    public let path: String?
    /// Runs that carry the plan but no unit.
    public let runs: [FollowRunRow]
    public let units: [FollowRunUnitGroup]
    public let isOutsidePlan: Bool
    public let hasLiveRun: Bool
    public let newestActivity: Date

    public var runCount: Int { runs.count + units.reduce(0) { $0 + $1.runs.count } }
}

public struct FollowUnitRow: Equatable, Identifiable, Sendable {
    public let planPath: String
    public let unit: FollowUnit
    public let badge: FollowBadge
    public var id: String { "\(planPath)/\(unit.id)" }
    public var label: String { FollowFormat.unitLabel(id: unit.id, title: unit.title) }
    public var speech: String { "\(label), \(badge.label)" }
}

public struct FollowPlanSection: Equatable, Identifiable, Sendable {
    public let plan: FollowPlan
    public let units: [FollowUnitRow]
    public var id: String { plan.id }
    public var doneCount: Int { units.filter { $0.unit.state == .done }.count }
    /// "Imported abc1234" and its time, or nil for a plan with no import record.
    public var importSha: String? { plan.latestImport.map { FollowFormat.shortSha($0.sha) } }
}

/// CI on a pull request row.
public enum FollowCIStatus: Equatable, Sendable {
    case loading
    case badge(FollowBadge)
    /// The CI read failed. Retry refetches CI only.
    case failed(String)
}

public struct FollowPRRow: Equatable, Identifiable, Sendable {
    public let pr: FollowPullRequest
    public let state: FollowBadge
    public let ci: FollowCIStatus
    public var id: String { pr.id }

    /// "#118 feat(export): reconciliation job, Open, Failing".
    public func speech(time: (Date) -> String = HomeOverview.clockTime) -> String {
        var parts = ["#\(pr.number) \(pr.title)", state.label]
        switch ci {
        case .loading: parts.append("CI loading")
        case let .badge(badge): parts.append(badge.text(time: time))
        case let .failed(message): parts.append("CI error, \(message)")
        }
        return parts.joined(separator: ", ")
    }
}

public struct FollowPhase: Equatable, Sendable {
    public let milestone: FollowMilestone
    public let totalPhases: Int
    public let completedPhases: Int
    public var fraction: Double {
        milestone.progress.total > 0 ? Double(milestone.progress.done) / Double(milestone.progress.total) : 0
    }
    /// `done/total`, in mono.
    public var progressText: String { "\(milestone.progress.done)/\(milestone.progress.total)" }
    public var isComplete: Bool { milestone.progress.total > 0 && milestone.progress.done >= milestone.progress.total }
}

public enum FollowVersionsPanel: Equatable, Sendable {
    case loading
    case offline
    case failed(String)
    case empty
    case items([FollowVersion], asOf: Date?)
}

/// What a selection resolves to.
public enum FollowSelection: Hashable, Sendable {
    case run(String)
    case unit(planPath: String, unitId: String)
    case pr(repo: String, number: Int)

    /// The same value the web writes to `?sel=`: `run:<id>`,
    /// `unit:<encoded planPath>:<unitId>`, `pr:<owner/name>#<n>`.
    public var formatted: String {
        switch self {
        case let .run(id): "run:\(id)"
        case let .unit(path, unitId): "unit:\(Self.encode(path)):\(unitId)"
        case let .pr(repo, number): "pr:\(repo)#\(number)"
        }
    }

    public static func parse(_ value: String?) -> FollowSelection? {
        guard let value, !value.isEmpty else { return nil }
        if value.hasPrefix("run:") {
            let id = String(value.dropFirst(4))
            return id.isEmpty ? nil : .run(id)
        }
        if value.hasPrefix("unit:") {
            let rest = value.dropFirst(5)
            guard let colon = rest.firstIndex(of: ":") else { return nil }
            let path = String(rest[..<colon])
            let unitId = String(rest[rest.index(after: colon)...])
            guard !path.isEmpty, !unitId.isEmpty, let decoded = path.removingPercentEncoding else { return nil }
            return .unit(planPath: decoded, unitId: unitId)
        }
        if value.hasPrefix("pr:") {
            let rest = value.dropFirst(3)
            guard let hash = rest.lastIndex(of: "#"), let number = Int(rest[rest.index(after: hash)...]) else { return nil }
            let repo = String(rest[..<hash])
            guard repo.split(separator: "/").count == 2 else { return nil }
            return .pr(repo: repo, number: number)
        }
        return nil
    }

    private static func encode(_ path: String) -> String {
        // encodeURIComponent keeps A-Z a-z 0-9 - _ . ! ~ * ' ( )
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-_.!~*'()")
        return path.addingPercentEncoding(withAllowedCharacters: allowed) ?? path
    }
}

/// The Follow screen, ready to render.
public struct FollowFeed: Equatable, Sendable {
    public let projectId: String
    public let projectName: String
    /// When the core read was generated: the "as of" time when offline.
    public let asOf: Date
    public let freshness: FollowFreshness
    /// Runs waiting for input, newest first. Never repeated in `runGroups`.
    public let pinned: [FollowRunRow]
    public let runGroups: [FollowRunGroupSection]
    public let plans: [FollowPlanSection]
    public let pullRequests: [FollowPRRow]
    public let phase: FollowPhase?
    public let versions: FollowVersionsPanel
    /// The bound repo names, for the header.
    public let repoNames: [String]
    /// No repo is bound: one "Bind a repo" prompt replaces the CI and Versions panels (AE6).
    public let noRepoBound: Bool

    public var isOffline: Bool { freshness.isOffline }
    /// Nothing that writes is enabled offline (AE5).
    public var allowsWrites: Bool { !freshness.isOffline }
    public var hasRuns: Bool { !pinned.isEmpty || !runGroups.isEmpty }
    public var liveRunCount: Int {
        runGroups.reduce(0) { total, group in
            total + group.runs.filter(\.isLive).count + group.units.reduce(0) { $0 + $1.runs.filter(\.isLive).count }
        }
    }

    /// "Offline, as of 12:04".
    public func offlineLabel(time: (Date) -> String = HomeOverview.clockTime) -> String {
        "Offline, as of \(time(asOf))"
    }

    /// "Couldn't refresh. Showing data from 12:04."
    public func staleBannerText(time: (Date) -> String = HomeOverview.clockTime) -> String? {
        guard case .stale = freshness else { return nil }
        return "Couldn't refresh. Showing data from \(time(asOf))."
    }

    public var staleReason: String? {
        if case let .stale(reason) = freshness { return reason }
        return nil
    }

    // MARK: Lookup

    public func run(id: String) -> FollowRunRow? {
        if let row = pinned.first(where: { $0.id == id }) { return row }
        for group in runGroups {
            if let row = group.runs.first(where: { $0.id == id }) { return row }
            for unit in group.units { if let row = unit.runs.first(where: { $0.id == id }) { return row } }
        }
        return nil
    }

    public func unit(planPath: String, unitId: String) -> FollowUnitRow? {
        plans.first { $0.plan.path == planPath }?.units.first { $0.unit.id == unitId }
    }

    public func pullRequest(repo: String, number: Int) -> FollowPRRow? {
        pullRequests.first { $0.pr.repo == repo && $0.pr.number == number }
    }

    /// Whether a selection still exists after a refetch. A gone selection
    /// pops back to the list with a note, as on the web.
    public func contains(_ selection: FollowSelection) -> Bool {
        switch selection {
        case let .run(id): run(id: id) != nil
        case let .unit(path, unitId): unit(planPath: path, unitId: unitId) != nil
        case let .pr(repo, number): pullRequest(repo: repo, number: number) != nil
        }
    }

    /// Pull requests that name a run, for the run detail.
    public func pullRequests(forRun id: String) -> [FollowPRRow] {
        pullRequests.filter { $0.pr.runIds.contains(id) }
    }

    /// Runs on a unit, live first.
    public func runs(forUnit unitId: String, planPath: String) -> [FollowRunRow] {
        var rows: [FollowRunRow] = pinned.filter { $0.run.unitId == unitId && $0.run.planPath == planPath }
        for group in runGroups where group.path == planPath {
            rows += group.units.filter { $0.unitId == unitId }.flatMap(\.runs)
        }
        return rows
    }

    /// The plan a pull request's unit belongs to. Unit ids repeat across plans, so
    /// a run on the PR names the plan; failing that, the PR's repo and the id must
    /// match exactly one plan, else the link is ambiguous and nil.
    public func planPath(for pr: FollowPullRequest) -> String? {
        guard let unitId = pr.unitId else { return nil }
        for id in pr.runIds {
            if let row = run(id: id), row.run.unitId == unitId, let path = row.run.planPath { return path }
        }
        let candidates = plans.filter { $0.plan.repo == pr.repo && $0.units.contains { $0.unit.id == unitId } }
        return candidates.count == 1 ? candidates[0].plan.path : nil
    }

    public func unit(forPullRequest pr: FollowPullRequest) -> FollowUnitRow? {
        guard let unitId = pr.unitId, let path = planPath(for: pr) else { return nil }
        return unit(planPath: path, unitId: unitId)
    }

    public func pullRequests(forUnit unitId: String, planPath: String) -> [FollowPRRow] {
        pullRequests.filter { $0.pr.unitId == unitId && self.planPath(for: $0.pr) == planPath }
    }
}

// MARK: - Building

public extension FollowFeed {
    /// Pending for longer than this reads "Stuck".
    static let stuckAfter: TimeInterval = 15 * 60
    /// Ended runs older than this are not listed.
    static let recentWindow: TimeInterval = 24 * 3600
    /// The Versions panel lists this many.
    static let versionLimit = 5

    private enum Bucket { case pinned, live, recent, hidden }

    private static func bucket(_ run: FollowRun, reference: Date) -> Bucket {
        switch run.status {
        case .awaitingInput: return .pinned
        case .pending, .active, .stopping: return .live
        case .complete, .error, .stale:
            let ended = run.endedAt ?? run.lastActivityAt
            return reference.timeIntervalSince(ended) <= recentWindow ? .recent : .hidden
        case .unknown:
            // A status this version does not know: trust the server's own grouping.
            switch run.group {
            case .pinned: return .pinned
            case .live: return .live
            case .recent, .unknown: return .recent
            }
        }
    }

    /// Builds the screen. `freshness` is `.offline` for a cached snapshot with
    /// no network: the feed then reads as of the snapshot, CI and Versions show
    /// Offline, and nothing is writable (AE5).
    static func build(
        core: FollowCore,
        ci: FollowSideLoad<FollowCI>,
        versions: FollowSideLoad<FollowVersions>,
        freshness: FollowFreshness,
        now: Date = Date()
    ) -> FollowFeed {
        // A snapshot is judged against the moment it was taken, not the moment it is shown.
        let reference = freshness.isOffline ? core.generatedAt : now

        func row(_ run: FollowRun, _ bucket: Bucket) -> FollowRunRow {
            let stuck = run.stuck || (run.status == .pending && reference.timeIntervalSince(run.startedAt) > stuckAfter)
            let end = run.endedAt ?? (bucket == .live || bucket == .pinned ? reference : run.lastActivityAt)
            return FollowRunRow(
                run: run,
                badge: FollowBadges.run(run.status, stuck: stuck),
                isLive: bucket == .live,
                duration: max(0, end.timeIntervalSince(run.startedAt))
            )
        }

        var pinned: [FollowRunRow] = []
        var grouped: [FollowRunRow] = []
        for run in core.runs {
            switch bucket(run, reference: reference) {
            case .pinned: pinned.append(row(run, .pinned))
            case .live: grouped.append(row(run, .live))
            case .recent: grouped.append(row(run, .recent))
            case .hidden: break
            }
        }
        pinned.sort { $0.run.lastActivityAt > $1.run.lastActivityAt }

        let plansByPath = Dictionary(core.plans.map { ($0.path, $0) }, uniquingKeysWith: { first, _ in first })
        let outsideIds = Set(core.runsOutsidePlan)

        return FollowFeed(
            projectId: core.project.id,
            projectName: core.project.name,
            asOf: core.generatedAt,
            freshness: freshness,
            pinned: pinned,
            runGroups: runGroups(grouped, plansByPath: plansByPath, outsideIds: outsideIds),
            plans: core.plans.map(planSection),
            pullRequests: pullRows(core.pullRequests, ci: ci, offline: freshness.isOffline),
            phase: phase(core),
            versions: versionsPanel(versions, offline: freshness.isOffline),
            repoNames: core.repos.map(\.repo),
            noRepoBound: core.repos.isEmpty || ci.value?.state == .noRepo || versions.value?.state == .noRepo
        )
    }

    // Live before recent, then newest activity first.
    private static func runOrder(_ a: FollowRunRow, _ b: FollowRunRow) -> Bool {
        if a.isLive != b.isLive { return a.isLive }
        if a.run.lastActivityAt != b.run.lastActivityAt { return a.run.lastActivityAt > b.run.lastActivityAt }
        return a.id < b.id
    }

    private static func runGroups(_ rows: [FollowRunRow], plansByPath: [String: FollowPlan], outsideIds: Set<String>) -> [FollowRunGroupSection] {
        var byPlan: [String: [FollowRunRow]] = [:]
        var order: [String] = []
        var outside: [FollowRunRow] = []
        for row in rows {
            if let path = row.run.planPath, !outsideIds.contains(row.id) {
                if byPlan[path] == nil { order.append(path) }
                byPlan[path, default: []].append(row)
            } else {
                outside.append(row)
            }
        }

        func newest(_ rows: [FollowRunRow]) -> Date { rows.map(\.run.lastActivityAt).max() ?? .distantPast }

        var sections: [FollowRunGroupSection] = order.map { path in
            let all = byPlan[path] ?? []
            let plan = plansByPath[path]
            let direct = all.filter { $0.run.unitId == nil }.sorted(by: runOrder)
            var unitIds: [String] = []
            for row in all { if let id = row.run.unitId, !unitIds.contains(id) { unitIds.append(id) } }
            let units: [FollowRunUnitGroup] = unitIds.map { id in
                let title = plan?.units.first { $0.id == id }.map { FollowFormat.unitLabel(id: id, title: $0.title) } ?? id
                return FollowRunUnitGroup(unitId: id, title: title, runs: all.filter { $0.run.unitId == id }.sorted(by: runOrder))
            }
            .sorted { a, b in
                let aLive = a.runs.contains(where: \.isLive)
                let bLive = b.runs.contains(where: \.isLive)
                if aLive != bLive { return aLive }
                let an = newest(a.runs), bn = newest(b.runs)
                if an != bn { return an > bn }
                return a.unitId < b.unitId
            }
            return FollowRunGroupSection(
                id: path, title: plan?.title ?? path, path: path, runs: direct, units: units,
                isOutsidePlan: false, hasLiveRun: all.contains(where: \.isLive), newestActivity: newest(all)
            )
        }
        sections.sort { a, b in
            if a.hasLiveRun != b.hasLiveRun { return a.hasLiveRun }
            if a.newestActivity != b.newestActivity { return a.newestActivity > b.newestActivity }
            return a.id < b.id
        }
        if !outside.isEmpty {
            sections.append(FollowRunGroupSection(
                id: "outside", title: "Runs outside a plan", path: nil, runs: outside.sorted(by: runOrder), units: [],
                isOutsidePlan: true, hasLiveRun: outside.contains(where: \.isLive), newestActivity: newest(outside)
            ))
        }
        return sections
    }

    // Units stay in plan order. A unit removed from the plan has no place in it, so it goes last.
    private static func planSection(_ plan: FollowPlan) -> FollowPlanSection {
        let rows = plan.units.map { FollowUnitRow(planPath: plan.path, unit: $0, badge: FollowBadges.unit($0.state, movedTo: $0.movedTo)) }
        let ordered = rows.filter { $0.unit.state != .removedFromPlan } + rows.filter { $0.unit.state == .removedFromPlan }
        return FollowPlanSection(plan: plan, units: ordered)
    }

    private static func pullRows(_ pulls: [FollowPullRequest], ci: FollowSideLoad<FollowCI>, offline: Bool) -> [FollowPRRow] {
        let ordered = pulls.sorted { a, b in
            let aOpen = a.state == .open, bOpen = b.state == .open
            if aOpen != bOpen { return aOpen }
            if a.repo != b.repo { return a.repo < b.repo }
            return a.number > b.number
        }
        return ordered.map { pr in
            let status: FollowCIStatus
            if offline {
                status = .badge(FollowBadges.offline)
            } else {
                switch ci {
                case .loading: status = .loading
                case let .failed(message): status = .failed(message)
                case let .loaded(value):
                    switch value.state {
                    case .error, .unknown: status = .failed(value.message ?? "CI could not be read.")
                    case .noRepo, .ok:
                        if let item = value.items.first(where: { $0.repo == pr.repo && $0.number == pr.number }) {
                            status = .badge(FollowBadges.ci(item))
                        } else {
                            status = .badge(FollowBadge("No checks", .neutral))
                        }
                    }
                }
            }
            return FollowPRRow(pr: pr, state: FollowBadges.pull(pr.state), ci: status)
        }
    }

    private static func phase(_ core: FollowCore) -> FollowPhase? {
        guard !core.milestones.isEmpty else { return nil }
        let complete = { (m: FollowMilestone) in m.progress.total > 0 && m.progress.done >= m.progress.total }
        let current = core.milestones.first { $0.id == core.currentMilestoneId }
            ?? core.milestones.first { !complete($0) }
            ?? core.milestones.last
        guard let current else { return nil }
        return FollowPhase(milestone: current, totalPhases: core.milestones.count, completedPhases: core.milestones.filter(complete).count)
    }

    private static func versionsPanel(_ versions: FollowSideLoad<FollowVersions>, offline: Bool) -> FollowVersionsPanel {
        if offline { return .offline }
        switch versions {
        case .loading: return .loading
        case let .failed(message): return .failed(message)
        case let .loaded(value):
            switch value.state {
            case .error, .unknown: return .failed(value.message ?? "Versions could not be read.")
            case .noRepo, .ok:
                guard !value.items.isEmpty else { return .empty }
                return .items(Array(value.items.prefix(versionLimit)), asOf: value.asOf)
            }
        }
    }
}

// MARK: - Offline snapshot

/// The last successful read of a project's Follow screen, kept on the phone so
/// Follow still renders offline, marked "as of" (AE5).
public struct FollowSnapshot: Codable, Sendable, Equatable {
    public var core: FollowCore
    public var ci: FollowCI?
    public var versions: FollowVersions?
    public var savedAt: Date

    public init(core: FollowCore, ci: FollowCI? = nil, versions: FollowVersions? = nil, savedAt: Date = Date()) {
        self.core = core
        self.ci = ci
        self.versions = versions
        self.savedAt = savedAt
    }

    /// Feed for the snapshot as it stands: its CI and Versions reads count as loaded when present.
    public func feed(freshness: FollowFreshness, now: Date = Date()) -> FollowFeed {
        FollowFeed.build(
            core: core,
            ci: ci.map { .loaded($0) } ?? .loading,
            versions: versions.map { .loaded($0) } ?? .loading,
            freshness: freshness,
            now: now
        )
    }
}

/// One snapshot file per workspace and project, under the app's storage root.
public struct FollowSnapshotStore: Sendable {
    private let store: JSONFileStore<FollowSnapshot>

    public init(store: JSONFileStore<FollowSnapshot>) { self.store = store }

    public init(workspaceSlug: String, projectId: String, in directory: URL? = nil) {
        self.init(store: .standard(named: Self.fileName(workspaceSlug: workspaceSlug, projectId: projectId), in: directory))
    }

    /// Slugs and ids are server-issued, but they become a file name: keep only safe characters.
    static func fileName(workspaceSlug: String, projectId: String) -> String {
        func safe(_ text: String) -> String {
            String(text.unicodeScalars.map { scalar in
                CharacterSet.alphanumerics.contains(scalar) || scalar == "-" ? Character(scalar) : "_"
            })
        }
        return "\(prefix)-\(safe(workspaceSlug))-\(safe(projectId))"
    }

    static let prefix = "follow"

    /// Sign-out: every project's snapshot, in every workspace, leaves the phone.
    public static func deleteAll(in directory: URL? = nil) {
        let folder = StorageRoot.folder(in: directory)
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        for file in files where file.lastPathComponent.hasPrefix("\(prefix)-") && file.pathExtension == "json" {
            try? FileManager.default.removeItem(at: file)
        }
    }

    public func load() -> FollowSnapshot? { try? store.read() }
    public func save(_ snapshot: FollowSnapshot) { try? store.write(snapshot) }
    public func clear() { try? store.delete() }
}
