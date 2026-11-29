#if os(iOS)
import SwiftUI

/// A square icon button. The accessibility label is required: an icon alone is
/// not a name. The look is 28 or 32 pt; the hit region is 44 pt.
public struct TLIconButton: View {
    private let systemName: String
    private let label: String
    private let size: TLControlSize
    private let action: () -> Void

    public init(systemName: String, label: String, size: TLControlSize = .md, action: @escaping () -> Void) {
        self.systemName = systemName
        self.label = label
        self.size = size
        self.action = action
    }

    public var body: some View {
        Button(action: action) {
            Image(systemName: systemName)
                .font(.tl(.body))
                .accessibilityHidden(true)
        }
        .buttonStyle(TLIconButtonStyle(size: size))
        .accessibilityLabel(label)
    }
}

struct TLIconButtonStyle: ButtonStyle {
    let size: TLControlSize
    func makeBody(configuration: Configuration) -> some View {
        TLButtonBody(variant: .ghost, size: size, isLoading: false, isIcon: true, configuration: configuration)
    }
}
#endif
