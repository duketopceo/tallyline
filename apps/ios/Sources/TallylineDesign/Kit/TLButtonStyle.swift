#if os(iOS)
import SwiftUI

public enum TLButtonVariant: Sendable {
    case primary, secondary, ghost, danger
}

/// Draws one kit button from a `ButtonStyle.Configuration`. It is a `View` so it
/// can read `isEnabled`. The four public styles are thin wrappers.
struct TLButtonBody: View {
    let variant: TLButtonVariant
    let size: TLControlSize
    let isLoading: Bool
    let isIcon: Bool
    let configuration: ButtonStyleConfiguration
    @Environment(\.isEnabled) private var isEnabled

    private var pressed: Bool { configuration.isPressed && !isLoading }

    private var label: Color {
        guard isEnabled else { return Theme.inkDisabled }
        switch variant {
        case .primary: return Theme.onAccent
        case .secondary: return Theme.ink
        case .ghost: return pressed ? Theme.ink : Theme.inkSubtle
        case .danger: return Theme.urgent
        }
    }

    private var fill: Color {
        switch variant {
        case .primary:
            guard isEnabled else { return Theme.surface3 }
            return pressed ? Theme.accentPressed : Theme.accent
        case .secondary, .ghost, .danger:
            return pressed && isEnabled ? Theme.surface2 : .clear
        }
    }

    private var border: Color? {
        switch variant {
        case .primary, .ghost: return nil
        case .secondary, .danger:
            guard isEnabled else { return Theme.liningFaint }
            return pressed ? Theme.liningStrong : Theme.lining
        }
    }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous)
        configuration.label
            .font(.tl(.button))
            .foregroundStyle(label)
            .lineLimit(nil)
            .multilineTextAlignment(.center)
            .padding(.horizontal, isIcon ? 0 : size.horizontalPadding)
            .frame(minWidth: isIcon ? size.height : nil, minHeight: size.height)
            .background(shape.fill(fill))
            .overlay { if let border { shape.strokeBorder(border, lineWidth: TLMetrics.hairline) } }
            .tlPulse(isLoading)
            // The look stays 28 or 32 pt; the layout and the hit region are 44 pt.
            .frame(minWidth: TLMetrics.hitRegion, minHeight: TLMetrics.hitRegion)
            .contentShape(Rectangle())
            .allowsHitTesting(!isLoading)
            .motion(.quick, value: pressed)
            .accessibilityValue(isLoading ? Text("Loading") : Text(""))
    }
}

public struct TLPrimaryButtonStyle: ButtonStyle {
    private let size: TLControlSize
    private let isLoading: Bool
    public init(size: TLControlSize = .md, isLoading: Bool = false) { self.size = size; self.isLoading = isLoading }
    public func makeBody(configuration: Configuration) -> some View {
        TLButtonBody(variant: .primary, size: size, isLoading: isLoading, isIcon: false, configuration: configuration)
    }
}

public struct TLSecondaryButtonStyle: ButtonStyle {
    private let size: TLControlSize
    private let isLoading: Bool
    public init(size: TLControlSize = .md, isLoading: Bool = false) { self.size = size; self.isLoading = isLoading }
    public func makeBody(configuration: Configuration) -> some View {
        TLButtonBody(variant: .secondary, size: size, isLoading: isLoading, isIcon: false, configuration: configuration)
    }
}

public struct TLGhostButtonStyle: ButtonStyle {
    private let size: TLControlSize
    private let isLoading: Bool
    public init(size: TLControlSize = .md, isLoading: Bool = false) { self.size = size; self.isLoading = isLoading }
    public func makeBody(configuration: Configuration) -> some View {
        TLButtonBody(variant: .ghost, size: size, isLoading: isLoading, isIcon: false, configuration: configuration)
    }
}

public struct TLDangerButtonStyle: ButtonStyle {
    private let size: TLControlSize
    private let isLoading: Bool
    public init(size: TLControlSize = .md, isLoading: Bool = false) { self.size = size; self.isLoading = isLoading }
    public func makeBody(configuration: Configuration) -> some View {
        TLButtonBody(variant: .danger, size: size, isLoading: isLoading, isIcon: false, configuration: configuration)
    }
}

/// A text button. While `isLoading` it shows `loadingTitle` (the progress form
/// of the label, "Saving…"), ignores input and pulses. It never shows a spinner.
public struct TLButton: View {
    private let title: String
    private let loadingTitle: String?
    private let variant: TLButtonVariant
    private let size: TLControlSize
    private let isLoading: Bool
    private let action: () -> Void

    public init(_ title: String, loadingTitle: String? = nil, variant: TLButtonVariant = .secondary, size: TLControlSize = .md, isLoading: Bool = false, action: @escaping () -> Void) {
        self.title = title
        self.loadingTitle = loadingTitle
        self.variant = variant
        self.size = size
        self.isLoading = isLoading
        self.action = action
    }

    public var body: some View {
        Button(action: { if !isLoading { action() } }) { Text(isLoading ? (loadingTitle ?? title) : title) }
            .tlButtonStyle(variant, size: size, isLoading: isLoading)
    }
}

public extension View {
    /// Applies a kit button style. The only sanctioned way to style a `Button`.
    @ViewBuilder
    func tlButtonStyle(_ variant: TLButtonVariant, size: TLControlSize = .md, isLoading: Bool = false) -> some View {
        switch variant {
        case .primary: buttonStyle(TLPrimaryButtonStyle(size: size, isLoading: isLoading))
        case .secondary: buttonStyle(TLSecondaryButtonStyle(size: size, isLoading: isLoading))
        case .ghost: buttonStyle(TLGhostButtonStyle(size: size, isLoading: isLoading))
        case .danger: buttonStyle(TLDangerButtonStyle(size: size, isLoading: isLoading))
        }
    }

    /// A chrome-less full-width row that is a button (`TLPlainButtonStyle`).
    func tlPlainButtonStyle() -> some View {
        buttonStyle(TLPlainButtonStyle())
    }
}

/// Full-width tappable row or card content with no chrome, for rows that are
/// buttons. Pressed shows `surface2`.
public struct TLPlainButtonStyle: ButtonStyle {
    public init() {}
    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? Theme.surface2 : .clear)
            .contentShape(Rectangle())
    }
}
#endif
