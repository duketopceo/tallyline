#if os(iOS)
import SwiftUI

/// Wraps `Menu` with the kit trigger: the secondary-button chrome and a chevron.
/// The popover itself is the system's. Native `Menu` appears only through this.
/// Destructive items are `Button(role: .destructive)`.
public struct TLMenu<Content: View>: View {
    private let title: String
    private let size: TLControlSize
    private let content: Content

    public init(_ title: String, size: TLControlSize = .md, @ViewBuilder content: () -> Content) {
        self.title = title
        self.size = size
        self.content = content()
    }

    public var body: some View {
        Menu {
            content
        } label: {
            HStack(spacing: Theme.spacing2) {
                Text(title)
                Image(systemName: "chevron.down")
                    .font(.tl(.micro))
                    .accessibilityHidden(true)
            }
            .font(.tl(.button))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, size.horizontalPadding)
            .frame(minHeight: size.height)
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous).strokeBorder(Theme.lining, lineWidth: TLMetrics.hairline))
            .frame(minWidth: TLMetrics.hitRegion, minHeight: TLMetrics.hitRegion)
            .contentShape(Rectangle())
        }
        .accessibilityLabel(title)
    }
}
#endif
