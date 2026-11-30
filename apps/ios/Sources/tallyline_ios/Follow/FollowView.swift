#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// A project's Follow screen: what the agents are doing on it and what shipped.
/// Hairline sections in DESIGN.md order: Needs input, Runs, Plans, Pull
/// requests, Roadmap phase, Versions. Detail is pushed, on iPhone and iPad.
struct FollowView: View {
    var session: SessionModel
    let model: FollowModel
    let actions: FollowActions
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: FollowLayout.flush) {
                content
            }
            .frame(maxWidth: FollowLayout.maxContentWidth, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .center)
        }
        .background(Theme.canvas)
        .navigationTitle("Follow")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ProfileToolbarItem(session: session)
            ToolbarItem(placement: .topBarTrailing) {
                TLIconButton(systemName: "arrow.clockwise", label: "Refresh") { Task { await refresh() } }
            }
        }
        .refreshable { await refresh() }
        .task { if model.needsRefresh() { await refresh() } }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active, model.needsRefresh(after: 5) { Task { await refresh() } }
        }
        .accessibilityIdentifier("follow-screen")
    }

    private func refresh() async { await model.refresh(client: session.client) }

    @ViewBuilder
    private var content: some View {
        if let feed = model.feed {
            loaded(feed)
        } else if let failure = model.failure {
            TLErrorState(
                title: "Could not load this project",
                reason: failure == .offline ? "You're offline, and this project has not been opened on this phone yet." : failure.message,
                onRetry: { Task { await refresh() } }
            )
            .padding(Theme.spacing3)
        } else {
            loading
        }
    }

    // MARK: Loaded

    @ViewBuilder
    private func loaded(_ feed: FollowFeed) -> some View {
        FollowHeader(feed: feed, now: model.now, actions: actions)
        if let banner = feed.staleBannerText() {
            FollowStaleBanner(text: banner, reason: feed.staleReason) { Task { await refresh() } }
        }
        FollowNeedsInputSection(feed: feed, actions: actions)
        FollowRunsSection(feed: feed, now: model.now, actions: actions)
        FollowPlansSection(feed: feed, now: model.now, actions: actions)
        FollowPRsSection(feed: feed, actions: actions)
        if feed.noRepoBound {
            FollowNoRepoSection()
        }
        FollowPhaseSection(feed: feed, actions: actions)
        if !feed.noRepoBound {
            FollowVersionsSection(feed: feed, actions: actions)
        }
    }

    // MARK: Loading

    /// Skeleton rows per panel, as DESIGN.md counts them.
    private var loading: some View {
        VStack(alignment: .leading, spacing: FollowLayout.flush) {
            TLSection("Needs input") { TLSkeleton(rows: 1) }
            TLSection("Runs") { TLSkeleton(rows: 4) }
            TLSection("Plans") { TLSkeleton(rows: 6) }
            TLSection("Pull requests") { TLSkeleton(rows: 3) }
            TLSection("Roadmap phase") { TLSkeleton(rows: 2) }
            TLSection("Versions") { TLSkeleton(rows: 3) }
        }
    }
}

enum FollowLayout {
    /// Rows and sections draw their own hairlines, so stacks add no gap between them.
    static let flush: CGFloat = TLMetrics.flush
    /// The readable column on iPad; a phone is narrower than this anyway.
    static let maxContentWidth: CGFloat = 720
}

/// Repo, freshness, and the Roadmap entry point.
struct FollowHeader: View {
    let feed: FollowFeed
    let now: Date
    let actions: FollowActions

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            Text(feed.projectName)
                .font(.tl(.headline))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            if !feed.repoNames.isEmpty {
                Text(feed.repoNames.joined(separator: ", "))
                    .font(.tl(.mono))
                    .foregroundStyle(Theme.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            FollowAdaptiveRow {
                HStack(spacing: Theme.spacing2) {
                    if feed.isOffline {
                        Circle().fill(Theme.neutral)
                            .frame(width: TLMetrics.statusDot, height: TLMetrics.statusDot)
                            .accessibilityHidden(true)
                    }
                    Text(followFreshnessText(feed, now: now))
                        .font(.tl(.monoSm))
                        .monospacedDigit()
                        .foregroundStyle(Theme.inkSubtle)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityIdentifier("follow-freshness")
                }
                Spacer(minLength: Theme.spacing2)
                TLButton("Roadmap", variant: .secondary, size: .sm, action: actions.openRoadmap)
            }
        }
        .padding(.horizontal, Theme.spacing3)
        .padding(.top, Theme.spacing3)
        .padding(.bottom, Theme.spacing2)
    }
}
#endif
