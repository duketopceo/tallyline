import Foundation

/// A write made while offline (or that failed in flight), replayed later.
public enum OutboxOperation: Codable, Sendable, Equatable {
    case createIssue(IssueCreate)
    case updateIssue(key: String, patch: IssuePatch)
    case addComment(key: String, body: String)

    /// Writes with the same ordering key run strictly in order. Edits and
    /// comments share their issue's key; each new issue stands alone.
    func orderingKey(entryId: String) -> String {
        switch self {
        case .createIssue: "new:\(entryId)"
        case .updateIssue(let key, _), .addComment(let key, _): "issue:\(key)"
        }
    }

    /// One line for the Outbox screen.
    public var summary: String {
        switch self {
        case .createIssue(let draft): "New issue: \(draft.title)"
        case .updateIssue(let key, let patch):
            if patch.teamId != nil { "\(key): change team" }
            else if let state = patch.state { "\(key): move to \(state.rawValue.replacingOccurrences(of: "_", with: " "))" }
            else if let priority = patch.priority { "\(key): priority \(priority.rawValue)" }
            else { "\(key): edit" }
        case .addComment(let key, _): "\(key): comment"
        }
    }
}

public enum OutboxStatus: Codable, Sendable, Equatable {
    /// Waiting for its next attempt.
    case pending
    /// Out of attempts or refused by the server. Needs Retry or Discard.
    case failed(reason: String)
    /// `409 STALE_WRITE`: the issue changed elsewhere. Parked until the person
    /// picks Keep mine or Use theirs; never retried silently. `serverVersion`
    /// is the issue version the server reported, used to rebase on Keep mine.
    case needsDecision(reason: String, serverVersion: Int?)
}

public struct OutboxEntry: Codable, Sendable, Equatable, Identifiable {
    /// Also the `Idempotency-Key`, so a replay after a lost response is safe.
    public let id: String
    public let workspaceSlug: String
    public let operation: OutboxOperation
    public let orderingKey: String
    public let createdAt: Date
    public var attempts: Int
    public var nextAttemptAt: Date
    public var status: OutboxStatus
    public var lastError: String?
    /// The issue `version` an `updateIssue` was made against, sent as
    /// `If-Match`. Nil means no precondition (older entries, older servers).
    public var baseVersion: Int? = nil
}

/// What the shell shows for a queued write. Derived from the persisted entry,
/// never stored: a new case here must not change the file format.
public enum OutboxDisplayState: String, Sendable, Equatable, CaseIterable {
    /// Saved on the phone, not yet attempted.
    case pending
    /// Attempted and failed; another try is scheduled.
    case retrying
    /// Out of attempts or refused. Needs Retry or Discard.
    case parked
}

public extension OutboxEntry {
    var displayState: OutboxDisplayState {
        switch status {
        case .failed, .needsDecision: return .parked
        case .pending: return attempts > 0 ? .retrying : .pending
        }
    }

    /// Parked by a stale write: the shell offers Keep mine / Use theirs
    /// instead of Retry.
    var needsDecision: Bool {
        if case .needsDecision = status { return true }
        return false
    }
}

/// Retry schedule from the plan: 1 s doubling to a 5 minute cap, 8 attempts.
public struct OutboxPolicy: Sendable {
    public var baseDelay: TimeInterval = 1
    public var maxDelay: TimeInterval = 300
    public var maxAttempts = 8

    public init() {}

    /// Delay after the given number of failed attempts (1-based).
    public func delay(afterAttempt attempt: Int) -> TimeInterval {
        let exponent = Double(max(0, attempt - 1))
        return min(maxDelay, baseDelay * pow(2, exponent))
    }
}

/// How a failed send should be handled.
public enum OutboxFailure: Error, Sendable, Equatable {
    /// Network down, timeout, 409 in flight (`IDEMPOTENCY_IN_PROGRESS`), 429, 5xx: try again later.
    case retryable(String)
    /// The server said no (validation, state machine, revoked access). Retrying
    /// unchanged will not help; park it with the server's reason.
    case rejected(String)
    /// `STALE_WRITE`: needs a person's decision, not a retry.
    case conflict(String, serverVersion: Int?)

    /// Classifies an API client error.
    public static func classify(_ error: Error) -> OutboxFailure {
        guard let api = error as? APIClientError else { return .retryable(String(describing: error)) }
        switch api {
        case .transport(let message):
            return .retryable(message)
        case .staleWrite(let message, let version):
            return .conflict(message ?? "Changed elsewhere", serverVersion: version)
        case .http(let status, let code, let message):
            let reason = message ?? "HTTP \(status)"
            // the only 409 that is not "first request still running"
            if status == 409, code == "STALE_WRITE" { return .conflict(reason, serverVersion: nil) }
            if status == 408 || status == 409 || status == 429 || status >= 500 { return .retryable(reason) }
            return .rejected(reason)
        case .decoding(let message):
            // The write landed; only the response did not parse. Replaying with
            // the same key returns the stored response, so retrying is safe.
            return .retryable(message)
        }
    }
}

/// Sends one entry. The app's implementation calls TrackerClient with
/// `idempotencyKey: entry.id`.
public protocol OutboxSender: Sendable {
    func send(_ entry: OutboxEntry) async throws
}

/// A sender that learns the issue's new `version` from the response, so later
/// queued writes to the same issue do not conflict with this one.
public protocol VersionReportingSender: OutboxSender {
    func sendReportingVersion(_ entry: OutboxEntry) async throws -> Int?
}

/// Persistence for the queue. `JSONFileStore` on device, in-memory in tests.
public protocol OutboxStore: Sendable {
    func load() throws -> [OutboxEntry]
    func save(_ entries: [OutboxEntry]) throws
}

public struct DrainResult: Sendable, Equatable {
    public var sent: [String] = []
    public var retrying: [String] = []
    public var failed: [String] = []
}

/// The outbox queue. All state changes are persisted before returning.
public actor Outbox {
    private let store: any OutboxStore
    private let policy: OutboxPolicy
    private let now: @Sendable () -> Date
    private var entries: [OutboxEntry]

    public init(store: any OutboxStore, policy: OutboxPolicy = OutboxPolicy(), now: @escaping @Sendable () -> Date = Date.init) {
        self.store = store
        self.policy = policy
        self.now = now
        self.entries = (try? store.load()) ?? []
    }

    public var all: [OutboxEntry] { entries }
    public var pendingCount: Int { entries.count }
    public var failedCount: Int { entries.filter { if case .failed = $0.status { true } else if case .needsDecision = $0.status { true } else { false } }.count }

    @discardableResult
    public func enqueue(_ operation: OutboxOperation, workspaceSlug: String, id: String = UUID().uuidString, baseVersion: Int? = nil) throws -> OutboxEntry {
        if let existing = entries.first(where: { $0.id == id }) { return existing }
        var base: Int?
        if case .updateIssue = operation { base = baseVersion }
        let entry = OutboxEntry(
            id: id,
            workspaceSlug: workspaceSlug,
            operation: operation,
            orderingKey: operation.orderingKey(entryId: id),
            createdAt: now(),
            attempts: 0,
            nextAttemptAt: now(),
            status: .pending,
            lastError: nil,
            baseVersion: base
        )
        entries.append(entry)
        do {
            try store.save(entries)
        } catch {
            entries.removeAll { $0.id == id }
            throw error
        }
        return entry
    }

    /// Entries allowed to send now: the oldest entry of each ordering key, if
    /// it is pending and due. Anything behind a waiting or failed entry waits.
    ///
    /// With `workspaceSlug`, only that workspace's entries are considered: the
    /// device credential is bound to one workspace, so an entry from another
    /// one must wait for its own workspace instead of replaying here.
    public func ready(workspaceSlug: String? = nil) -> [OutboxEntry] {
        var seen = Set<String>()
        var out: [OutboxEntry] = []
        let t = now()
        for entry in entries {
            if let workspaceSlug, entry.workspaceSlug != workspaceSlug { continue }
            guard seen.insert(entry.orderingKey).inserted else { continue }
            if entry.status == .pending, entry.nextAttemptAt.timeIntervalSinceReferenceDate <= t.timeIntervalSinceReferenceDate { out.append(entry) }
        }
        return out
    }

    /// Sends everything ready, repeating until nothing more is ready now.
    public func drain(using sender: any OutboxSender, workspaceSlug: String? = nil) async -> DrainResult {
        var result = DrainResult()
        var attempted = Set<String>()
        while true {
            let batch = ready(workspaceSlug: workspaceSlug).filter { !attempted.contains($0.id) }
            if batch.isEmpty { break }
            for entry in batch {
                attempted.insert(entry.id)
                do {
                    var newVersion: Int?
                    if let reporter = sender as? any VersionReportingSender {
                        newVersion = try await reporter.sendReportingVersion(entry)
                    } else {
                        try await sender.send(entry)
                    }
                    entries.removeAll { $0.id == entry.id }
                    result.sent.append(entry.id)
                    if let base = entry.baseVersion, let newVersion, case .updateIssue = entry.operation {
                        rebase(orderingKey: entry.orderingKey, from: base, to: newVersion)
                    }
                } catch {
                    if record(failure: OutboxFailure.classify(error), for: entry.id) {
                        result.failed.append(entry.id)
                    } else {
                        result.retrying.append(entry.id)
                    }
                }
                try? store.save(entries)
            }
        }
        return result
    }

    /// When the next entry becomes due, for scheduling a timer.
    public func nextWake(workspaceSlug: String? = nil) -> Date? {
        entries.filter { $0.status == .pending && (workspaceSlug == nil || $0.workspaceSlug == workspaceSlug) }.map(\.nextAttemptAt).min()
    }

    public func retry(_ id: String) throws {
        guard let i = entries.firstIndex(where: { $0.id == id }) else { return }
        entries[i].attempts = 0
        entries[i].status = .pending
        entries[i].nextAttemptAt = now()
        try store.save(entries)
    }

    /// Keep mine: send the edit again against the server's current version, so
    /// it overwrites the other change knowingly. Writes queued behind it on the
    /// same issue made against the same old version move along with it.
    public func keepMine(_ id: String) throws {
        guard let i = entries.firstIndex(where: { $0.id == id }), case .needsDecision(_, let serverVersion) = entries[i].status else { return }
        let old = entries[i].baseVersion
        let key = entries[i].orderingKey
        entries[i].baseVersion = serverVersion
        entries[i].attempts = 0
        entries[i].status = .pending
        entries[i].nextAttemptAt = now()
        if let old, let serverVersion { rebase(orderingKey: key, from: old, to: serverVersion) }
        try store.save(entries)
    }

    /// Use theirs: drop the local edit and keep the server's version.
    public func useTheirs(_ id: String) throws {
        guard let i = entries.firstIndex(where: { $0.id == id }), entries[i].needsDecision else { return }
        try discard(id)
    }

    public func discard(_ id: String) throws {
        entries.removeAll { $0.id == id }
        try store.save(entries)
    }

    /// Sign-out: nothing queued may outlive the credential.
    public func wipe() throws {
        entries = []
        try store.save(entries)
    }

    /// Moves queued entries of one issue from the version they were written
    /// against to the version the server now reports.
    private func rebase(orderingKey: String, from old: Int, to new: Int) {
        for i in entries.indices where entries[i].orderingKey == orderingKey && entries[i].baseVersion == old {
            entries[i].baseVersion = new
        }
    }

    /// Returns true when the entry is now parked as failed.
    private func record(failure: OutboxFailure, for id: String) -> Bool {
        guard let i = entries.firstIndex(where: { $0.id == id }) else { return false }
        entries[i].attempts += 1
        switch failure {
        case .conflict(let reason, let serverVersion):
            entries[i].lastError = reason
            entries[i].status = .needsDecision(reason: reason, serverVersion: serverVersion)
            return true
        case .rejected(let reason):
            entries[i].lastError = reason
            entries[i].status = .failed(reason: reason)
            return true
        case .retryable(let reason):
            entries[i].lastError = reason
            if entries[i].attempts >= policy.maxAttempts {
                entries[i].status = .failed(reason: "Gave up after \(entries[i].attempts) tries: \(reason)")
                return true
            }
            entries[i].nextAttemptAt = now().addingTimeInterval(policy.delay(afterAttempt: entries[i].attempts))
            return false
        }
    }
}

/// Replays outbox entries through the tracker API, using the entry id as the
/// `Idempotency-Key` so a replay after a lost response applies once.
public struct TrackerOutboxSender: VersionReportingSender {
    public let client: APIClient

    public init(client: APIClient) {
        self.client = client
    }

    public func send(_ entry: OutboxEntry) async throws {
        _ = try await sendReportingVersion(entry)
    }

    /// Returns the issue's new version after an edit (nil from a server that
    /// predates the write contract, or for creates and comments).
    public func sendReportingVersion(_ entry: OutboxEntry) async throws -> Int? {
        let ws = entry.workspaceSlug
        switch entry.operation {
        case .createIssue(let draft):
            _ = try await client.createIssue(ws: ws, draft, idempotencyKey: entry.id)
            return nil
        case .updateIssue(let key, let patch):
            let issue = try await client.updateIssue(ws: ws, key: key, patch, idempotencyKey: entry.id, ifMatchVersion: entry.baseVersion)
            return issue.version
        case .addComment(let key, let body):
            _ = try await client.addComment(ws: ws, key: key, body: body, idempotencyKey: entry.id)
            return nil
        }
    }
}
