#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Where the Following stack can go. Pushed on iPhone and iPad alike.
enum FollowRoute: Hashable {
    case project(String)
    case detail(project: String, FollowSelection)
    case roadmap(project: String)
    case issue(String)
}

/// The Following tab: projects with live and waiting run counts. A project row
/// opens that project's Follow screen. It replaces Home, Now and Projects.
struct FollowingView: View {
    var session: SessionModel
    let credential: DeviceCredential
    @Environment(ShellState.self) private var shell
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @State private var path: [FollowRoute] = []
    @State private var showCreate = false
    @State private var models = FollowModelStore()

    private var workspace: WorkspaceModel { session.workspace }
    private var isOffline: Bool { !session.offline.isOnline }

    private var cards: [HomeProjectCard] {
        HomeOverview.cards(projects: workspace.projects, summary: workspace.summary, fetchedAt: workspace.fetchedAt, runs: workspace.runCounts)
    }

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                VStack(alignment: .leading, spacing: FollowLayout.flush) {
                    content
                }
                .frame(maxWidth: FollowLayout.maxContentWidth, alignment: .leading)
                .frame(maxWidth: .infinity, alignment: .center)
            }
            .background(Theme.canvas)
            .navigationTitle("Following")
            .toolbar {
                ProfileToolbarItem(session: session)
                if !isOffline {
                    ToolbarItem(placement: .topBarTrailing) {
                        TLIconButton(systemName: "plus", label: "New project") { showCreate = true }
                    }
                }
            }
            .refreshable { await session.refresh() }
            .navigationDestination(for: FollowRoute.self) { route in destination(route) }
            .sheet(isPresented: $showCreate) { CreateProjectView(session: session, credential: credential) }
        }
        .accessibilityIdentifier("following-screen")
    }

    // MARK: Root list

    @ViewBuilder
    private var content: some View {
        if isOffline, let fetchedAt = workspace.fetchedAt {
            Text("Offline, as of \(HomeOverview.clockTime(fetchedAt))")
                .font(.tl(.monoSm))
                .monospacedDigit()
                .foregroundStyle(Theme.inkSubtle)
                .padding(.horizontal, Theme.spacing3)
                .padding(.vertical, Theme.spacing2)
                .accessibilityIdentifier("following-offline")
        }
        if workspace.fetchedAt == nil && !workspace.failed {
            TLSection("Projects") { TLSkeleton(rows: 4) }
        } else if workspace.failed && workspace.projects.isEmpty {
            TLErrorState(title: "Could not load projects", reason: isOffline ? "You're offline." : "The server could not answer.", onRetry: { Task { await session.refresh() } })
                .padding(Theme.spacing3)
        } else if cards.isEmpty {
            TLEmptyState(
                title: "No active projects",
                message: "Projects group issues toward a goal. Create one to see it here.",
                actionTitle: isOffline ? nil : "New project",
                action: { showCreate = true }
            )
        } else {
            TLSection("Projects", count: cards.count) {
                ForEach(cards) { card in
                    TLRow(action: { path.append(.project(card.id)) }) {
                        FollowingRowView(card: card, stacked: dynamicTypeSize.isAccessibilitySize)
                    }
                }
            }
        }
    }

    // MARK: Destinations

    private func actions(for projectId: String) -> FollowActions {
        let model = models.model(projectId: projectId, workspaceSlug: credential.workspaceSlug)
        let client = { session.client }
        return FollowActions(
            select: { path.append(.detail(project: projectId, $0)) },
            openRoadmap: { path.append(.roadmap(project: projectId)) },
            openIssues: { shell.tab = .issues },
            openIssue: { path.append(.issue($0)) },
            retryCore: { Task { await model.refresh(client: client()) } },
            retryCI: { Task { await model.refreshCI(client: client()) } },
            retryVersions: { Task { await model.refreshVersions(client: client()) } }
        )
    }

    @ViewBuilder
    private func destination(_ route: FollowRoute) -> some View {
        switch route {
        case let .project(id):
            let model = models.model(projectId: id, workspaceSlug: credential.workspaceSlug)
            FollowView(
                session: session, model: model,
                actions: actions(for: id)
            )
        case let .detail(id, selection):
            let model = models.model(projectId: id, workspaceSlug: credential.workspaceSlug)
            switch selection {
            case let .run(runId):
                FollowRunDetail(session: session, model: model, runId: runId, actions: actions(for: id))
            case let .unit(planPath, unitId):
                FollowUnitDetail(session: session, model: model, planPath: planPath, unitId: unitId, actions: actions(for: id))
            case let .pr(repo, number):
                FollowPRDetail(session: session, model: model, repo: repo, number: number, actions: actions(for: id))
            }
        case let .roadmap(id):
            RoadmapView(workspace: workspace, scopeProjectId: id) { _ in }
                .navigationTitle("Roadmap")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ProfileToolbarItem(session: session) }
        case let .issue(key):
            IssueLoaderView(session: session, credential: credential, key: key)
        }
    }
}

/// One project in the Following list: name, what needs you, what is live, and open work.
struct FollowingRowView: View {
    let card: HomeProjectCard
    var stacked = false

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            Text(card.name)
                .font(.tl(.bodyStrong))
                .foregroundStyle(Theme.ink)
                .lineLimit(stacked ? nil : 2)
                .fixedSize(horizontal: false, vertical: true)
            if card.waitingRuns > 0 || card.liveRuns > 0 {
                FollowAdaptiveRow {
                    if card.waitingRuns > 0 {
                        FollowBadgeView(badge: FollowBadge(card.waitingRuns == 1 ? "1 needs input" : "\(card.waitingRuns) need input", .urgent))
                    }
                    if card.liveRuns > 0 {
                        FollowBadgeView(badge: FollowBadge("\(card.liveRuns) live", .healthy))
                    }
                }
            }
            Text(openLine)
                .font(.tl(.monoSm))
                .monospacedDigit()
                .foregroundStyle(Theme.inkSubtle)
                .fixedSize(horizontal: false, vertical: true)
            if let activity = card.lastActivity {
                Text(activity.displayText())
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkSubtle)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(card.accessibilityLabel())
    }

    private var openLine: String {
        var parts = ["\(card.openCount) open"]
        if card.inProgress > 0 { parts.append("\(card.inProgress) in progress") }
        if card.inReview > 0 { parts.append("\(card.inReview) in review") }
        return parts.joined(separator: " · ")
    }
}

#Preview("Following rows") {
    VStack(spacing: FollowLayout.flush) {
        TLRow { FollowingRowView(card: .previewWaiting) }
        TLRow { FollowingRowView(card: .previewIdle) }
    }
    .background(Theme.canvas)
}

#Preview("Following rows, largest text") {
    ScrollView {
        VStack(spacing: FollowLayout.flush) {
            TLRow { FollowingRowView(card: .previewWaiting, stacked: true) }
            TLRow { FollowingRowView(card: .previewIdle, stacked: true) }
        }
    }
    .background(Theme.canvas)
    .dynamicTypeSize(.accessibility5)
}

private extension HomeProjectCard {
    static var previewWaiting: HomeProjectCard {
        HomeProjectCard(
            id: "k", name: "Kate", done: 4, total: 10, openCount: 6, inProgress: 2, inReview: 1,
            lastActivity: HomeActivityLine(sentence: "Builder finished KATE-1", at: Date().addingTimeInterval(-200)),
            liveRuns: 2, waitingRuns: 1
        )
    }

    static var previewIdle: HomeProjectCard {
        HomeProjectCard(id: "i", name: "Idle", done: 0, total: 0, openCount: 0, inProgress: 0, inReview: 0, lastActivity: nil)
    }
}
#endif
