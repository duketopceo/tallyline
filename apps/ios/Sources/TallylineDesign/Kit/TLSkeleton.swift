#if os(iOS)
import SwiftUI

/// Marks a region as loading: its real layout is redacted into placeholder
/// blocks that pulse in opacity only (static under Reduce Motion). The region is
/// not interactive. After about four seconds it adds a muted line and, when
/// `onRetry` is given, a Retry action. A centred spinner is never a loading state.
struct TLSkeletonModifier: ViewModifier {
    let isLoading: Bool
    let onRetry: (() -> Void)?
    @State private var slow = false

    func body(content: Content) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            content
                .redacted(reason: isLoading ? .placeholder : [])
                .tlPulse(isLoading)
                .allowsHitTesting(!isLoading)
                .accessibilityHidden(isLoading)
                .overlay {
                    if isLoading {
                        Color.clear
                            .accessibilityElement()
                            .accessibilityLabel(Text("Loading"))
                    }
                }
            if isLoading, slow {
                HStack(spacing: Theme.spacing3) {
                    Text("Still loading. The server is slow to answer.")
                        .font(.tl(.caption))
                        .foregroundStyle(Theme.inkSubtle)
                    if let onRetry {
                        TLButton("Retry", variant: .secondary, size: .sm, action: onRetry)
                    }
                }
                .padding(.horizontal, Theme.spacing3)
                .padding(.vertical, Theme.spacing2)
            }
        }
        .task(id: isLoading) {
            slow = false
            guard isLoading else { return }
            try? await Task.sleep(for: .seconds(TLMetrics.slowLoadSeconds))
            if !Task.isCancelled { slow = true }
        }
    }
}

public extension View {
    /// Redacts the view into a pulsing skeleton while `isLoading`.
    func tlSkeleton(_ isLoading: Bool, onRetry: (() -> Void)? = nil) -> some View {
        modifier(TLSkeletonModifier(isLoading: isLoading, onRetry: onRetry))
    }
}

/// Placeholder rows with the final row layout (same count and heights), for
/// lists that have no data yet. Pass the real row count when it is known.
public struct TLSkeleton: View {
    private let rows: Int
    private let onRetry: (() -> Void)?

    public init(rows: Int = 4, onRetry: (() -> Void)? = nil) {
        self.rows = rows
        self.onRetry = onRetry
    }

    public var body: some View {
        VStack(spacing: 0) {
            ForEach(0..<rows, id: \.self) { _ in
                TLRow {
                    VStack(alignment: .leading, spacing: Theme.spacing1) {
                        Text("Placeholder issue title text")
                        Text("ENG-000 · Placeholder")
                            .font(.tl(.monoSm))
                            .foregroundStyle(Theme.inkSubtle)
                    }
                }
            }
        }
        .tlSkeleton(true, onRetry: onRetry)
        .accessibilityIdentifier("tl-skeleton")
    }
}
#endif
