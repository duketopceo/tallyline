#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Pull requests with their CI. CI is a badge in each row and loads on its own.
struct FollowPRsSection: View {
    let feed: FollowFeed
    let actions: FollowActions

    private var anyCIFailed: Bool {
        feed.pullRequests.contains { if case .failed = $0.ci { true } else { false } }
    }

    var body: some View {
        TLSection("Pull requests", count: feed.pullRequests.count, trailing: {
            if anyCIFailed {
                TLButton("Retry CI", variant: .ghost, size: .sm, action: actions.retryCI)
            }
        }, content: {
            if feed.pullRequests.isEmpty {
                TLEmptyState(
                    title: "No pull requests",
                    message: "No pull requests linked to this project's runs. A PR appears when a run opens one or a PR link is added to an issue.",
                    isCompact: true
                )
            } else {
                ForEach(feed.pullRequests) { row in
                    TLRow(action: { actions.select(.pr(repo: row.pr.repo, number: row.pr.number)) }) {
                        FollowPRRowView(row: row)
                    }
                }
            }
        })
    }
}

struct FollowPRRowView: View {
    let row: FollowPRRow

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            Text(row.pr.title)
                .font(.tl(.body))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
            FollowAdaptiveRow {
                Text("#\(row.pr.number)")
                    .font(.tl(.monoSm))
                    .monospacedDigit()
                    .foregroundStyle(Theme.inkSubtle)
                FollowBadgeView(badge: row.state)
                FollowCIView(status: row.ci)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.speech())
    }
}

/// CI on a row: loading placeholder, the status badge, or the failure reason.
struct FollowCIView: View {
    let status: FollowCIStatus

    var body: some View {
        switch status {
        case .loading:
            Text("Checking CI")
                .font(.tl(.caption))
                .foregroundStyle(Theme.inkSubtle)
                .tlSkeleton(true)
        case let .badge(badge):
            FollowBadgeView(badge: badge)
        case .failed:
            FollowBadgeView(badge: FollowBadge("CI error", .attention))
        }
    }
}
#endif
