#if os(iOS)
import SwiftUI

/// A hairline section: heading over a 1 pt top rule, then content. It replaces
/// cards for grouping, so it has no background, shadow or radius. Sections do
/// not nest more than one level.
public struct TLSection<Trailing: View, Content: View>: View {
    private let title: String
    private let count: Int?
    private let trailing: Trailing
    private let content: Content

    public init(_ title: String, count: Int? = nil, @ViewBuilder trailing: () -> Trailing, @ViewBuilder content: () -> Content) {
        self.title = title
        self.count = count
        self.trailing = trailing()
        self.content = content()
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Rectangle().fill(Theme.liningFaint).frame(height: TLMetrics.hairline)
            HStack(alignment: .firstTextBaseline, spacing: Theme.spacing2) {
                Text(title)
                    .font(.tl(.bodyStrong))
                    .foregroundStyle(Theme.ink)
                    .accessibilityAddTraits(.isHeader)
                if let count {
                    Text("\(count)")
                        .font(.tl(.monoSm))
                        .monospacedDigit()
                        .foregroundStyle(Theme.inkSubtle)
                }
                Spacer(minLength: Theme.spacing2)
                trailing
            }
            .padding(.horizontal, Theme.spacing3)
            .padding(.vertical, Theme.spacing2)
            content
        }
    }
}

public extension TLSection where Trailing == EmptyView {
    init(_ title: String, count: Int? = nil, @ViewBuilder content: () -> Content) {
        self.init(title, count: count, trailing: { EmptyView() }, content: content)
    }
}
#endif
