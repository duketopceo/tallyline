#if os(iOS)
import SwiftUI

/// Nothing here yet: what belongs here, why it is empty, and one action. The
/// three flavours stay distinct in copy (first-run, filtered, permission), and
/// an error is never an empty state; use `TLErrorState`. The compact form is one
/// line and the action, for panels inside a list.
public struct TLEmptyState: View {
    private let title: String
    private let message: String
    private let actionTitle: String?
    private let isCompact: Bool
    private let action: (() -> Void)?

    public init(title: String, message: String, actionTitle: String? = nil, isCompact: Bool = false, action: (() -> Void)? = nil) {
        self.title = title
        self.message = message
        self.actionTitle = actionTitle
        self.isCompact = isCompact
        self.action = action
    }

    public var body: some View {
        VStack(spacing: Theme.spacing2) {
            if !isCompact {
                Text(title)
                    .font(.tl(.headline))
                    .foregroundStyle(Theme.ink)
                    .multilineTextAlignment(.center)
                    .accessibilityAddTraits(.isHeader)
            }
            Text(message)
                .font(.tl(.body))
                .foregroundStyle(Theme.inkSubtle)
                .multilineTextAlignment(.center)
            if let actionTitle, let action {
                TLButton(actionTitle, variant: isCompact ? .ghost : .secondary, action: action)
            }
        }
        .padding(.horizontal, Theme.spacing4)
        .padding(.vertical, isCompact ? Theme.spacing3 : Theme.spacing8)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("tl-empty-state")
    }
}
#endif
