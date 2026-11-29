#if os(iOS)
import SwiftUI

/// A list row: at least 44 pt tall on touch, 1 pt `liningFaint` rule beneath,
/// no card, no shadow. Selected rows use `accentSoft`. Give it an `action` and
/// it becomes a button with a pressed state.
public struct TLRow<Content: View>: View {
    private let isSelected: Bool
    private let action: (() -> Void)?
    private let content: Content

    public init(isSelected: Bool = false, action: (() -> Void)? = nil, @ViewBuilder content: () -> Content) {
        self.isSelected = isSelected
        self.action = action
        self.content = content()
    }

    private var row: some View {
        content
            .font(isSelected ? .tl(.bodyStrong) : .tl(.body))
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, Theme.spacing3)
            .padding(.vertical, Theme.spacing2)
            .frame(maxWidth: .infinity, minHeight: TLMetrics.hitRegion, alignment: .leading)
            .background(isSelected ? Theme.accentSoft : Color.clear)
            .overlay(alignment: .bottom) {
                Rectangle().fill(Theme.liningFaint).frame(height: TLMetrics.hairline)
            }
            .contentShape(Rectangle())
    }

    public var body: some View {
        if let action {
            Button(action: action) { row }
                .buttonStyle(TLPlainButtonStyle())
                .accessibilityAddTraits(isSelected ? .isSelected : [])
        } else {
            row.accessibilityAddTraits(isSelected ? .isSelected : [])
        }
    }
}

public extension View {
    /// Strips `List` chrome so a `TLRow` draws its own hairline. Apply to each
    /// row inside a plain `List`.
    func tlListRow() -> some View {
        listRowInsets(EdgeInsets())
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}
#endif
