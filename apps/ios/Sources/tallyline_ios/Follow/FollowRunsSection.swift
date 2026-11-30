#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Needs input, then Runs: live first, then recent, grouped by plan and unit.
struct FollowNeedsInputSection: View {
    let feed: FollowFeed
    let actions: FollowActions

    var body: some View {
        Group {
            if !feed.pinned.isEmpty {
                VStack(spacing: FollowLayout.flush) {
                    ForEach(feed.pinned) { row in
                        FollowNeedsInputBlock(row: row) { actions.select(.run(row.id)) }
                    }
                }
                .padding(.top, Theme.spacing3)
            }
        }
        .onChange(of: feed.pinned.map(\.id)) { old, new in
            // DESIGN.md: a newly pinned run is announced once, politely ("TLY-142 needs input").
            let added = Set(new).subtracting(old)
            for row in feed.pinned where added.contains(row.id) {
                AccessibilityNotification.Announcement("\(row.run.issueKey) needs input").post()
            }
        }
    }
}

struct FollowRunsSection: View {
    let feed: FollowFeed
    let now: Date
    let actions: FollowActions

    private var count: Int { feed.runGroups.reduce(0) { $0 + $1.runCount } }

    var body: some View {
        TLSection("Runs", count: count) {
            if feed.runGroups.isEmpty {
                TLEmptyState(
                    title: "No runs",
                    message: "No agent runs on this project in the last 24 hours. Assign an issue to an agent to start a run.",
                    actionTitle: "Open issues",
                    isCompact: true,
                    action: actions.openIssues
                )
            } else {
                ForEach(feed.runGroups) { group in
                    groupView(group)
                }
            }
        }
    }

    @ViewBuilder
    private func groupView(_ group: FollowRunGroupSection) -> some View {
        VStack(alignment: .leading, spacing: FollowLayout.flush) {
            VStack(alignment: .leading, spacing: Theme.spacing1) {
                Text(group.title)
                    .font(.tl(.bodyStrong))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                if let path = group.path {
                    Text(path)
                        .font(.tl(.monoSm))
                        .foregroundStyle(Theme.inkSubtle)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityLabel("Plan file \(path)")
                }
            }
            .padding(.horizontal, Theme.spacing3)
            .padding(.top, Theme.spacing2)
            .padding(.bottom, Theme.spacing1)
            ForEach(group.runs) { row in runRow(row) }
            ForEach(group.units) { unit in
                Text(unit.title)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
                    .padding(.horizontal, Theme.spacing3)
                    .padding(.top, Theme.spacing2)
                    .padding(.bottom, Theme.spacing1)
                    .accessibilityAddTraits(.isHeader)
                ForEach(unit.runs) { row in runRow(row) }
            }
        }
    }

    private func runRow(_ row: FollowRunRow) -> some View {
        TLRow(action: { actions.select(.run(row.id)) }) {
            FollowRunRowView(row: row, now: now)
        }
    }
}
#endif
