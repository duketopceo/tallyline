#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Roadmap phase: the current milestone and its progress. Roadmap opens from here and from the header.
struct FollowPhaseSection: View {
    let feed: FollowFeed
    let actions: FollowActions

    var body: some View {
        TLSection("Roadmap phase") {
            if let phase = feed.phase {
                TLRow(action: actions.openRoadmap) {
                    VStack(alignment: .leading, spacing: Theme.spacing2) {
                        FollowAdaptiveRow {
                            Text(phase.milestone.title)
                                .font(.tl(.bodyStrong))
                                .foregroundStyle(Theme.ink)
                                .fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: Theme.spacing2)
                            Text(phase.progressText)
                                .font(.tl(.mono))
                                .monospacedDigit()
                                .foregroundStyle(Theme.inkMuted)
                        }
                        FollowProgressBar(fraction: phase.fraction)
                        Text("\(phase.completedPhases) of \(phase.totalPhases) phases complete" + (phase.milestone.targetDate.map { " · target \($0)" } ?? ""))
                            .font(.tl(.monoSm))
                            .monospacedDigit()
                            .foregroundStyle(Theme.inkSubtle)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(phase.milestone.title), \(phase.milestone.progress.done) of \(phase.milestone.progress.total) done, \(phase.completedPhases) of \(phase.totalPhases) phases complete. Opens the roadmap")
                }
            } else {
                TLEmptyState(
                    title: "No milestones",
                    message: "No milestones yet. Phases in an imported plan become milestones.",
                    actionTitle: "Open roadmap",
                    isCompact: true,
                    action: actions.openRoadmap
                )
            }
        }
    }
}

/// Versions from GitHub: loading, offline, failed, empty or the newest few.
struct FollowVersionsSection: View {
    let feed: FollowFeed
    let actions: FollowActions

    var body: some View {
        TLSection("Versions") {
            switch feed.versions {
            case .loading:
                TLSkeleton(rows: 3, onRetry: actions.retryVersions)
            case .offline:
                TLEmptyState(title: "Offline", message: "Offline. Versions load when the phone is back online.", isCompact: true)
            case let .failed(message):
                TLErrorState(title: "Could not load versions", reason: message, onRetry: actions.retryVersions)
                    .padding(.horizontal, Theme.spacing3)
                    .padding(.bottom, Theme.spacing3)
            case .empty:
                TLEmptyState(title: "No versions", message: "No releases or tags yet.", isCompact: true)
            case let .items(items, _):
                ForEach(items) { version in
                    TLRow {
                        VStack(alignment: .leading, spacing: Theme.spacing1) {
                            FollowAdaptiveRow {
                                Text(version.tag)
                                    .font(.tl(.mono))
                                    .foregroundStyle(Theme.ink)
                                Spacer(minLength: Theme.spacing2)
                                if let published = version.publishedAt {
                                    Text(published, format: .dateTime.year().month(.abbreviated).day())
                                        .font(.tl(.monoSm))
                                        .monospacedDigit()
                                        .foregroundStyle(Theme.inkSubtle)
                                }
                            }
                            if let line = version.notes.split(separator: "\n").first.map(String.init), !line.isEmpty {
                                Text(line)
                                    .font(.tl(.caption))
                                    .foregroundStyle(Theme.inkMuted)
                                    .lineLimit(2)
                            }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }
}

/// AE6: one prompt replaces the CI and Versions panels when no repo is bound.
struct FollowNoRepoSection: View {
    var body: some View {
        TLSection("CI and versions") {
            TLEmptyState(
                title: "No repo bound",
                message: "No repo is bound to this project. Bind one in Tallyline on the web, under Settings, Integrations, to see CI and versions here.",
                isCompact: true
            )
        }
    }
}
#endif
