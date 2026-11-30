#if os(iOS)
import Foundation
import Observation
import TallylineCore

/// Loads one project's Follow screen: the cached snapshot first, then the core
/// read, CI and versions, each on its own so a GitHub failure never blanks the
/// runs, PRs or plans (R5). A failed read keeps the rows on screen; offline
/// shows the last snapshot marked "as of" and nothing writable (AE5).
@MainActor @Observable
final class FollowModel {
    let projectId: String
    private let workspaceSlug: String
    @ObservationIgnored private let store: FollowSnapshotStore

    /// The screen, ready to render. Nil until a snapshot or the first read arrives.
    private(set) var feed: FollowFeed?
    /// Set only while there is nothing to show: no snapshot and the core read failed.
    private(set) var failure: FollowFailure?
    private(set) var isRefreshing = false
    /// When the last full read finished (device clock), so a screen coming back
    /// into view does not refetch within a few seconds.
    @ObservationIgnored private(set) var lastRefreshAt: Date?
    /// The moment the screen is judged against (fixed in fixture mode).
    private(set) var now = FollowModel.currentTime

    @ObservationIgnored private var core: FollowCore?
    @ObservationIgnored private var ci: FollowSideLoad<FollowCI> = .loading
    @ObservationIgnored private var versions: FollowSideLoad<FollowVersions> = .loading
    @ObservationIgnored private var freshness: FollowFreshness = .current

    static var currentTime: Date {
        #if DEBUG
        if FixtureMode.isActive { return FixtureMode.referenceDate }
        #endif
        return Date()
    }

    init(projectId: String, workspaceSlug: String) {
        self.projectId = projectId
        self.workspaceSlug = workspaceSlug
        self.store = FollowSnapshotStore(workspaceSlug: workspaceSlug, projectId: projectId)
        if let snapshot = store.load() {
            core = snapshot.core
            if let cached = snapshot.ci { ci = .loaded(cached) }
            if let cached = snapshot.versions { versions = .loaded(cached) }
            rebuild()
        }
    }

    var isLoadingFirstRead: Bool { feed == nil && failure == nil }

    /// True when nothing was read yet or the last read is older than `seconds`.
    func needsRefresh(after seconds: TimeInterval = 20) -> Bool {
        guard let lastRefreshAt else { return true }
        return Date().timeIntervalSince(lastRefreshAt) > seconds
    }

    /// Reads everything again. Rows stay on screen while it runs.
    func refresh(client: APIClient?) async {
        guard let client, !isRefreshing else { return }
        isRefreshing = true
        defer { isRefreshing = false }
        async let coreResult = Self.result { try await client.followCore(ws: workspaceSlug, projectId: projectId) }
        async let ciResult = Self.result { try await client.followCI(ws: workspaceSlug, projectId: projectId) }
        async let versionsResult = Self.result { try await client.followVersions(ws: workspaceSlug, projectId: projectId) }
        let (coreOutcome, ciOutcome, versionsOutcome) = await (coreResult, ciResult, versionsResult)
        // Leaving the screen or ending a pull cancels the reads; that says nothing about the network.
        if Task.isCancelled { return }
        now = Self.currentTime
        lastRefreshAt = Date()

        switch coreOutcome {
        case let .success(value):
            core = value
            failure = nil
            freshness = .current
        case let .failure(error):
            let reason = FollowFailure.classify(error)
            if core == nil {
                failure = reason
            } else {
                freshness = reason == .offline ? .offline : .stale(reason: reason.message)
            }
        }
        ci = Self.merge(ciOutcome, previous: ci)
        versions = Self.merge(versionsOutcome, previous: versions)
        rebuild()
        save()
    }

    /// Retry for CI only.
    func refreshCI(client: APIClient?) async {
        guard let client else { return }
        let previous = ci
        ci = .loading
        rebuild()
        let outcome = await Self.result { try await client.followCI(ws: workspaceSlug, projectId: projectId) }
        if Task.isCancelled {
            ci = previous
            rebuild()
            return
        }
        ci = Self.merge(outcome, previous: previous)
        rebuild()
        save()
    }

    /// Retry for versions only.
    func refreshVersions(client: APIClient?) async {
        guard let client else { return }
        let previous = versions
        versions = .loading
        rebuild()
        let outcome = await Self.result { try await client.followVersions(ws: workspaceSlug, projectId: projectId) }
        if Task.isCancelled {
            versions = previous
            rebuild()
            return
        }
        versions = Self.merge(outcome, previous: previous)
        rebuild()
        save()
    }

    private func rebuild() {
        guard let core else { return }
        feed = FollowFeed.build(core: core, ci: ci, versions: versions, freshness: freshness, now: now)
    }

    private func save() {
        guard let core, !freshness.isOffline else { return }
        store.save(FollowSnapshot(core: core, ci: ci.value, versions: versions.value, savedAt: now))
    }

    private static func result<T: Sendable>(_ work: @Sendable () async throws -> T) async -> Result<T, Error> {
        do { return .success(try await work()) } catch { return .failure(error) }
    }

    /// A side read that fails keeps its last value when the phone is offline, and reads as failed otherwise.
    private static func merge<T: Sendable & Equatable>(_ outcome: Result<T, Error>, previous: FollowSideLoad<T>) -> FollowSideLoad<T> {
        switch outcome {
        case let .success(value): return .loaded(value)
        case let .failure(error):
            let reason = FollowFailure.classify(error)
            if reason == .offline, case .loaded = previous { return previous }
            return .failed(reason.message)
        }
    }
}

/// One `FollowModel` per project, so the list, the detail screens and the
/// refresh on foreground share what was already read.
@MainActor
final class FollowModelStore {
    private var models: [String: FollowModel] = [:]

    func model(projectId: String, workspaceSlug: String) -> FollowModel {
        let key = "\(workspaceSlug)/\(projectId)"
        if let existing = models[key] { return existing }
        let created = FollowModel(projectId: projectId, workspaceSlug: workspaceSlug)
        models[key] = created
        return created
    }
}
#endif
