#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// What the Follow screens can do. Rows call these; they never navigate on their own.
struct FollowActions {
    var select: (FollowSelection) -> Void
    var openRoadmap: () -> Void
    var openIssues: () -> Void
    var openIssue: (String) -> Void
    var retryCore: () -> Void
    var retryCI: () -> Void
    var retryVersions: () -> Void
}

extension FollowTone {
    /// The status colour for the dot. Text never takes it: colour never carries meaning alone.
    var color: Color {
        switch self {
        case .urgent: Theme.urgent
        case .attention: Theme.attention
        case .healthy: Theme.healthy
        case .neutral: Theme.neutral
        }
    }
}

/// A status dot and its label. Flat, no pill: the label carries the meaning.
struct FollowBadgeView: View {
    let badge: FollowBadge

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Theme.spacing1) {
            Circle()
                .fill(badge.tone.color)
                .frame(width: TLMetrics.statusDot, height: TLMetrics.statusDot)
                .accessibilityHidden(true)
            Text(badge.text())
                .font(.tl(.caption))
                .foregroundStyle(Theme.inkMuted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }
}

/// Lays children out in a row, and stacks them at accessibility text sizes so
/// nothing clips. The switch follows the text size category, not measured
/// widths, so the layout never flips while text scales.
struct FollowAdaptiveRow<Content: View>: View {
    var spacing: CGFloat = Theme.spacing2
    @ViewBuilder var content: Content
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        if dynamicTypeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: Theme.spacing1) { content }
        } else {
            HStack(alignment: .firstTextBaseline, spacing: spacing) { content }
        }
    }
}

struct FollowRunRowView: View {
    let row: FollowRunRow
    let now: Date

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            FollowAdaptiveRow {
                FollowBadgeView(badge: row.badge)
                Spacer(minLength: Theme.spacing2)
                Text(row.durationText)
                    .font(.tl(.monoSm))
                    .monospacedDigit()
                    .foregroundStyle(Theme.inkSubtle)
            }
            HStack(alignment: .firstTextBaseline, spacing: Theme.spacing2) {
                Glint(pulsing: row.isLive && row.run.status == .active)
                    .accessibilityHidden(true)
                Text(row.run.agentName)
                    .font(.tl(.bodyStrong))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            FollowAdaptiveRow {
                Text(row.run.issueKey)
                    .font(.tl(.monoSm))
                    .foregroundStyle(Theme.inkSubtle)
                Text(FollowFormat.ago(row.run.lastActivityAt, now: now))
                    .font(.tl(.monoSm))
                    .foregroundStyle(Theme.inkSubtle)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(row.speech(now: now))
    }
}

/// The Needs input block (DESIGN.md): the one lit edge on the screen.
struct FollowNeedsInputBlock: View {
    let row: FollowRunRow
    let open: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            FollowAdaptiveRow {
                FollowBadgeView(badge: row.badge)
                Text(row.run.issueKey)
                    .font(.tl(.monoSm))
                    .foregroundStyle(Theme.inkSubtle)
                Spacer(minLength: Theme.spacing2)
                Text(row.durationText)
                    .font(.tl(.monoSm))
                    .monospacedDigit()
                    .foregroundStyle(Theme.inkSubtle)
            }
            Text(row.run.question ?? "Waiting for input")
                .font(.tl(.body))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: Theme.spacing2) {
                Glint()
                    .accessibilityHidden(true)
                Text(row.run.agentName)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
            }
            TLButton("Open", variant: .primary, action: open)
        }
        .padding(Theme.spacing3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusMd, style: .continuous).strokeBorder(Theme.liningBright, lineWidth: TLMetrics.hairline))
        .padding(.horizontal, Theme.spacing3)
        .padding(.bottom, Theme.spacing3)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("follow-needs-input")
    }
}

/// A thin progress bar from tokens only.
struct FollowProgressBar: View {
    let fraction: Double

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Rectangle().fill(Theme.surface3)
                Rectangle().fill(Theme.accent).frame(width: proxy.size.width * min(max(fraction, 0), 1))
            }
        }
        .frame(height: Theme.spacing1)
        .clipShape(RoundedRectangle(cornerRadius: Theme.radiusXs, style: .continuous))
        .accessibilityHidden(true)
    }
}

/// A key and value on one line (stacked at large text).
struct FollowFact: View {
    let label: String
    let value: String
    var mono = false
    /// What VoiceOver reads for the value, when the raw text (a file path) is not a readable word.
    var spoken: String?

    var body: some View {
        FollowAdaptiveRow {
            Text(label)
                .font(.tl(.caption))
                .foregroundStyle(Theme.inkSubtle)
            Spacer(minLength: Theme.spacing2)
            Text(value)
                .font(.tl(mono ? .monoSm : .body))
                .monospacedDigit()
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityLabel(spoken ?? value)
        }
        .padding(.horizontal, Theme.spacing3)
        .padding(.vertical, Theme.spacing1)
        .frame(minHeight: TLMetrics.hitRegion)
        .accessibilityElement(children: .combine)
    }
}

/// "Couldn't refresh. Showing data from 12:04." with Retry. Rows stay below it.
struct FollowStaleBanner: View {
    let text: String
    let reason: String?
    let retry: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            HStack(alignment: .firstTextBaseline, spacing: Theme.spacing2) {
                Circle().fill(Theme.attention)
                    .frame(width: TLMetrics.statusDot, height: TLMetrics.statusDot)
                    .accessibilityHidden(true)
                Text(text)
                    .font(.tl(.body))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let reason {
                Text(reason)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
            }
            TLButton("Retry", variant: .secondary, size: .sm, action: retry)
        }
        .padding(Theme.spacing3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("follow-stale-banner")
    }
}

/// The relative "as of" word for a header: "Updated 12s ago" or the offline label.
func followFreshnessText(_ feed: FollowFeed, now: Date) -> String {
    if feed.isOffline { return feed.offlineLabel() }
    return "Updated \(FollowFormat.ago(feed.asOf, now: now))"
}
#endif
