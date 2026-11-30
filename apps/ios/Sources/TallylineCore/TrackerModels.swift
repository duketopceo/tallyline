import Foundation

/// Issue board models — mirror `apps/api` issue rows and the list/detail
/// response shapes the `/v1` routes return. Optional fields follow the
/// schema's nullable columns.
public enum IssueState: String, Codable, Sendable, CaseIterable {
    case triage, backlog, todo
    case inProgress = "in_progress"
    case inReview = "in_review"
    case done, canceled, duplicate
}

public enum IssuePriority: String, Codable, Sendable, CaseIterable {
    case none, urgent, high, medium, low
}

public struct Issue: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let key: String
    public let number: Int
    public let title: String
    public let description: String?
    public let state: IssueState
    public let priority: IssuePriority
    public let estimate: Int?
    public let dueDate: Date?
    public let assigneeType: String?
    public let assigneeId: String?
    public let delegateType: String?
    public let delegateId: String?
    public let creatorType: String
    public let creatorId: String?
    public let projectId: String?
    public let cycleId: String?
    public let parentId: String?
    public let source: String
    public let occurrenceCount: Int
    public let createdAt: Date
    public let updatedAt: Date
    /// Present on list and detail responses; absent on a bare create or patch.
    public var labels: [IssueLabel]? = nil
    /// True while an unfinished issue blocks this one (list responses).
    public var blocked: Bool? = nil
    /// The issue's team. Optional so a server that does not send it still decodes.
    public var teamId: String? = nil
    /// The web permalink the server builds (`https://<web origin>/issues/<KEY>`).
    /// Optional on purpose: clients copy it as given and never assemble links.
    public var url: String? = nil
    /// Write-contract version, sent back as `If-Match`. Nil from an API that
    /// predates the contract (no precondition is sent then).
    public var version: Int? = nil

    public init(
        id: String, key: String, number: Int, title: String, description: String?, state: IssueState,
        priority: IssuePriority, estimate: Int?, dueDate: Date?, assigneeType: String?, assigneeId: String?,
        delegateType: String?, delegateId: String?, creatorType: String, creatorId: String?, projectId: String?,
        cycleId: String?, parentId: String?, source: String, occurrenceCount: Int, createdAt: Date, updatedAt: Date,
        labels: [IssueLabel]? = nil, blocked: Bool? = nil, teamId: String? = nil, url: String? = nil,
        version: Int? = nil
    ) {
        self.id = id; self.key = key; self.number = number; self.title = title; self.description = description
        self.state = state; self.priority = priority; self.estimate = estimate; self.dueDate = dueDate
        self.assigneeType = assigneeType; self.assigneeId = assigneeId
        self.delegateType = delegateType; self.delegateId = delegateId
        self.creatorType = creatorType; self.creatorId = creatorId
        self.projectId = projectId; self.cycleId = cycleId; self.parentId = parentId
        self.source = source; self.occurrenceCount = occurrenceCount
        self.createdAt = createdAt; self.updatedAt = updatedAt
        self.labels = labels; self.blocked = blocked; self.teamId = teamId; self.url = url
        self.version = version
    }
}

/// The label fields an issue row carries.
public struct IssueLabel: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let name: String
    public let color: String?

    public init(id: String, name: String, color: String? = nil) {
        self.id = id; self.name = name; self.color = color
    }
}

public struct IssueComment: Codable, Sendable, Identifiable {
    public let id: String
    public let issueId: String
    public let actorType: String
    public let actorId: String?
    public let body: String
    public let createdAt: Date
}

/// `GET /projects` returns the whole `projects` row. Everything past the
/// name is optional so an older or slimmer server still decodes.
public struct Project: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let name: String
    public let description: String?
    public let status: String?
    public let teamId: String?
    public let iconUrl: String?
    public let startDate: Date?
    public let targetDate: Date?
    public let createdAt: Date?

    public init(id: String, name: String, description: String? = nil, status: String? = nil, teamId: String? = nil, iconUrl: String? = nil, startDate: Date? = nil, targetDate: Date? = nil, createdAt: Date? = nil) {
        self.id = id; self.name = name; self.description = description; self.status = status
        self.teamId = teamId; self.iconUrl = iconUrl; self.startDate = startDate
        self.targetDate = targetDate; self.createdAt = createdAt
    }
}

/// A dated step inside a project (`GET /milestones`). `progress` counts the
/// milestone's issues, canceled and duplicate excluded.
public struct Milestone: Codable, Sendable, Identifiable, Hashable {
    public struct Progress: Codable, Sendable, Hashable {
        public let total: Int
        public let done: Int
    }

    public let id: String
    public let projectId: String
    public let title: String
    public let targetDate: Date?
    public let done: Bool
    public let progress: Progress?
}

/// `GET /roadmap/summary`: exact counts per project and milestone, computed by
/// the server. Clients never derive these from the issues they happen to hold.
public struct RoadmapSummary: Codable, Sendable, Equatable {
    public struct Totals: Codable, Sendable, Equatable {
        public let issues: Int
        public let done: Int
        public let closed: Int
        public let doneSince: Int
    }

    public struct ProjectCounts: Codable, Sendable, Equatable, Identifiable {
        public let projectId: String
        public let total: Int
        public let done: Int
        public let closed: Int
        public let inProgress: Int
        public let inReview: Int
        public let doneSince: Int?
        public var id: String { projectId }

        /// What a project the summary does not mention reads as.
        public static func zero(_ projectId: String) -> ProjectCounts {
            ProjectCounts(projectId: projectId, total: 0, done: 0, closed: 0, inProgress: 0, inReview: 0, doneSince: nil)
        }
    }

    public struct MilestoneCounts: Codable, Sendable, Equatable, Identifiable {
        public let milestoneId: String
        public let total: Int
        public let done: Int
        public var id: String { milestoneId }
    }

    public struct PullRequest: Codable, Sendable, Equatable {
        public let number: Int
        public let url: String
        public let title: String?
        public let repo: String?
    }

    /// One thing that finished in the window: a PR merge or a move to done.
    public struct Merge: Codable, Sendable, Equatable, Identifiable {
        public let id: String
        public let issueKey: String
        public let issueTitle: String
        public let projectId: String?
        public let actorName: String?
        public let actorType: String
        public let at: Date
        public let pr: PullRequest?
    }

    public let generatedAt: Date
    public let since: Date
    public let totals: Totals
    public let projects: [ProjectCounts]
    public let milestones: [MilestoneCounts]
    public let merges: [Merge]

    /// Counts for a project. A project the summary does not mention has no
    /// issues yet, so it reads as zero rather than missing.
    public func counts(forProject id: String) -> ProjectCounts {
        projects.first { $0.projectId == id }
            ?? .zero(id)
    }

    public func counts(forMilestone id: String) -> MilestoneCounts {
        milestones.first { $0.milestoneId == id } ?? MilestoneCounts(milestoneId: id, total: 0, done: 0)
    }
}

public struct Cycle: Codable, Sendable, Identifiable {
    public let id: String
    public let name: String?
    public let number: Int?
    public let startsAt: Date?
    public let endsAt: Date?
    public let isActive: Bool
}

public struct Label: Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let color: String?
}

public struct Team: Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let key: String
}

public struct Member: Codable, Sendable, Identifiable {
    /// The membership id. Assign with `userId`.
    public let id: String
    public let userId: String?
    public let name: String?
    public let email: String?
    public let role: String
}

public struct Agent: Codable, Sendable, Identifiable {
    public let id: String
    public let name: String
    public let harness: String?
}

/// Review-queue row: an `in_review` issue with its most recent dispatch.
/// Flat, as `GET /review-queue` returns it.
public struct ReviewQueueEntry: Codable, Sendable, Identifiable, Hashable {
    public let id: String
    public let key: String
    public let title: String
    public let priority: IssuePriority
    public let updatedAt: Date
    public let dispatchId: String
    public let dispatchStatus: String
    public let agentName: String
    public let sessionAt: Date
}

/// One page of `GET /issues`. With `updatedSince` it is a delta page, ordered
/// by change time; follow `nextCursor` until it is nil.
public struct IssuePage: Codable, Sendable {
    public let issues: [Issue]
    public let nextCursor: String?
}

// List envelopes. Every list route wraps its rows in a named key.
struct CommentList: Decodable { let comments: [IssueComment] }
struct ProjectList: Decodable { let projects: [Project] }
struct CycleList: Decodable { let cycles: [Cycle] }
struct LabelList: Decodable { let labels: [Label] }
struct TeamList: Decodable { let teams: [Team] }
struct MemberList: Decodable { let members: [Member] }
struct AgentList: Decodable { let agents: [Agent] }
struct ReviewQueueList: Decodable { let queue: [ReviewQueueEntry] }
struct MilestoneList: Decodable { let milestones: [Milestone] }

public extension Issue {
    /// The issue as it will look once `patch` lands, for optimistic display.
    /// The server's answer replaces it on the next sync.
    func applying(_ patch: IssuePatch, at now: Date = Date()) -> Issue {
        var next = Issue(
            id: id, key: key, number: number,
            title: patch.title ?? title,
            description: patch.description ?? description,
            state: patch.state ?? state,
            priority: patch.priority ?? priority,
            estimate: patch.estimate ?? estimate,
            dueDate: dueDate,
            assigneeType: patch.cleared.contains(.assignee) ? nil : (patch.assigneeId != nil ? (patch.assigneeType ?? "human") : assigneeType),
            assigneeId: patch.cleared.contains(.assignee) ? nil : (patch.assigneeId ?? assigneeId),
            delegateType: patch.delegateType ?? delegateType,
            delegateId: patch.delegateId ?? delegateId,
            creatorType: creatorType, creatorId: creatorId,
            projectId: patch.cleared.contains(.project) ? nil : (patch.projectId ?? projectId),
            cycleId: patch.cleared.contains(.cycle) ? nil : (patch.cycleId ?? cycleId),
            parentId: parentId, source: source, occurrenceCount: occurrenceCount,
            createdAt: createdAt, updatedAt: now,
            labels: labels, blocked: blocked, teamId: patch.teamId ?? teamId, url: url,
            // the version the edit was made against; the server's answer replaces it
            version: version
        )
        if let ids = patch.labelIds {
            next.labels = (labels ?? []).filter { ids.contains($0.id) }
        }
        return next
    }
}

// MARK: - Follow (Design v1)

/// A raw-value enum that decodes an unknown server value as `.unknown` instead
/// of failing the whole read, so a newer API never blanks the Follow screen.
public protocol FollowTolerantEnum: RawRepresentable, Codable, Sendable where RawValue == String {
    static var unknownCase: Self { get }
}

public extension FollowTolerantEnum {
    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = Self(rawValue: raw) ?? Self.unknownCase
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        try c.encode(rawValue)
    }
}

public enum FollowUnitState: String, FollowTolerantEnum, CaseIterable {
    case triage, queued, running
    case inReview = "in_review"
    case done, dropped
    case notImported = "not_imported"
    case removedFromPlan = "removed_from_plan"
    case unknown
    public static var unknownCase: FollowUnitState { .unknown }
}

public enum FollowRunStatus: String, FollowTolerantEnum, CaseIterable {
    case pending, active, awaitingInput, complete, error, stale, stopping
    case unknown
    public static var unknownCase: FollowRunStatus { .unknown }
}

public enum FollowRunGroup: String, FollowTolerantEnum, CaseIterable {
    case pinned, live, recent
    case unknown
    public static var unknownCase: FollowRunGroup { .unknown }
}

public enum FollowPullState: String, FollowTolerantEnum, CaseIterable {
    case open, merged, closed
    case unknown
    public static var unknownCase: FollowPullState { .unknown }
}

public enum FollowCIState: String, FollowTolerantEnum, CaseIterable {
    case passing, failing, pending
    case noChecks = "no-checks"
    case unavailable, error
    case unknown
    public static var unknownCase: FollowCIState { .unknown }
}

/// Endpoint-level state of the CI and versions reads.
public enum FollowEndpointState: String, FollowTolerantEnum, CaseIterable {
    case ok, error
    case noRepo = "no-repo"
    case unknown
    public static var unknownCase: FollowEndpointState { .unknown }
}

public struct FollowUnit: Codable, Sendable, Hashable {
    public let id: String
    public let title: String
    public let state: FollowUnitState
    public let issueKey: String?
    public let phase: String?
    public let liveRunId: String?
    /// Name of the project the unit's issue now lives in, when it moved.
    public let movedTo: String?
}

public struct FollowImport: Codable, Sendable, Hashable {
    public let sha: String
    public let importedAt: Date
}

public struct FollowPlan: Codable, Sendable, Hashable, Identifiable {
    public let path: String
    public let title: String
    public let repo: String
    /// Nil for a plan imported before the server kept import records.
    public let latestImport: FollowImport?
    public let units: [FollowUnit]
    public var id: String { "\(repo):\(path)" }
}

public struct FollowRun: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    public let status: FollowRunStatus
    public let agentName: String
    public let issueKey: String
    public let issueTitle: String
    public let planPath: String?
    public let unitId: String?
    public let startedAt: Date
    public let lastActivityAt: Date
    public let endedAt: Date?
    public let group: FollowRunGroup
    /// Pending for more than 15 minutes.
    public let stuck: Bool
    /// The elicitation text, only while the run waits for input.
    public let question: String?
}

public struct FollowPullRequest: Codable, Sendable, Hashable, Identifiable {
    public let repo: String
    public let number: Int
    public let title: String
    public let state: FollowPullState
    /// Always an https://github.com link, built by the server.
    public let url: String
    public let unitId: String?
    public let runIds: [String]
    public var id: String { "\(repo)#\(number)" }
}

public struct FollowMilestone: Codable, Sendable, Hashable, Identifiable {
    public struct Progress: Codable, Sendable, Hashable {
        public let done: Int
        public let total: Int
    }
    public let id: String
    public let title: String
    /// `YYYY-MM-DD`, or nil.
    public let targetDate: String?
    public let progress: Progress
}

public struct FollowRepo: Codable, Sendable, Hashable {
    public let repo: String
    public let installationBound: Bool
}

/// `GET /projects/:id/follow`: Tallyline's own data, no GitHub reads.
public struct FollowCore: Codable, Sendable, Equatable {
    public struct ProjectRef: Codable, Sendable, Hashable {
        public let id: String
        public let name: String
    }
    public let project: ProjectRef
    public let plans: [FollowPlan]
    /// Ordered pinned, then live, then recent.
    public let runs: [FollowRun]
    public let runsOutsidePlan: [String]
    public let pullRequests: [FollowPullRequest]
    public let milestones: [FollowMilestone]
    public let currentMilestoneId: String?
    public let repos: [FollowRepo]
    public let generatedAt: Date
}

public struct FollowCIItem: Codable, Sendable, Hashable, Identifiable {
    public let repo: String
    public let number: Int
    public let state: FollowCIState
    /// `permission` when the GitHub App lacks `checks: read`.
    public let reason: String?
    /// Set when the value is a cached one served under a rate limit.
    public let asOf: Date?
    public var id: String { "\(repo)#\(number)" }
}

/// `GET …/follow/ci`.
public struct FollowCI: Codable, Sendable, Equatable {
    public let state: FollowEndpointState
    public let asOf: Date?
    public let items: [FollowCIItem]
    public let message: String?
}

public struct FollowVersion: Codable, Sendable, Hashable, Identifiable {
    public let repo: String
    public let tag: String
    /// Tag prefix: `v`, `ios-v`, `design-v`. The `v` series leads.
    public let series: String
    public let publishedAt: Date?
    /// Plain text.
    public let notes: String
    public let url: String
    public var id: String { "\(repo)@\(tag)" }
}

/// `GET …/follow/versions`.
public struct FollowVersions: Codable, Sendable, Equatable {
    public let state: FollowEndpointState
    public let asOf: Date?
    public let items: [FollowVersion]
    public let message: String?
}

// MARK: - Portfolio run counts (Following list)

/// The per-project run counts the Following list shows, from
/// `GET /portfolio`. Only the fields the app reads are decoded.
public struct PortfolioProjectRuns: Codable, Sendable, Hashable, Identifiable {
    public let id: String
    /// Sessions pending, active or stopping.
    public let liveRuns: Int
    /// Sessions waiting for an answer.
    public let waitingRuns: Int

    public init(id: String, liveRuns: Int, waitingRuns: Int) {
        self.id = id
        self.liveRuns = liveRuns
        self.waitingRuns = waitingRuns
    }
}

public struct PortfolioRuns: Codable, Sendable, Equatable {
    public let projects: [PortfolioProjectRuns]

    public init(projects: [PortfolioProjectRuns]) {
        self.projects = projects
    }

    /// Counts by project id.
    public var byProject: [String: PortfolioProjectRuns] {
        Dictionary(projects.map { ($0.id, $0) }, uniquingKeysWith: { _, last in last })
    }
}
