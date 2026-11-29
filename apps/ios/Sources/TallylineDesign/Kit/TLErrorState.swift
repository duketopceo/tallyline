#if os(iOS)
import SwiftUI

/// A failed region: the reason in plain words and a Retry. It carries the lit
/// lining edge and an urgent dot, is scoped to the region that failed, and never
/// dismisses itself. A refetch failure over existing rows is a stale banner, not
/// this state.
public struct TLErrorState: View {
    private let title: String
    private let reason: String
    private let retryTitle: String
    private let onRetry: (() -> Void)?

    public init(title: String = "Could not load this", reason: String, retryTitle: String = "Retry", onRetry: (() -> Void)? = nil) {
        self.title = title
        self.reason = reason
        self.retryTitle = retryTitle
        self.onRetry = onRetry
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            HStack(alignment: .firstTextBaseline, spacing: Theme.spacing2) {
                Circle().fill(Theme.urgent)
                    .frame(width: TLMetrics.statusDot, height: TLMetrics.statusDot)
                    .accessibilityHidden(true)
                Text(title)
                    .font(.tl(.bodyStrong))
                    .foregroundStyle(Theme.ink)
                    .accessibilityAddTraits(.isHeader)
            }
            Text(reason)
                .font(.tl(.body))
                .foregroundStyle(Theme.inkMuted)
            if let onRetry {
                TLButton(retryTitle, variant: .secondary, action: onRetry)
            }
        }
        .padding(Theme.spacing3)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusMd, style: .continuous).strokeBorder(Theme.liningBright, lineWidth: TLMetrics.hairline))
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("tl-error-state")
    }
}
#endif
