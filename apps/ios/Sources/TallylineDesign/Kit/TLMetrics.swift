#if os(iOS)
import SwiftUI

/// Control measurements from DESIGN.md "Control Kit" and "Touch hit region".
/// Heights are minimums: text at accessibility sizes grows a control, never
/// clips it.
public enum TLMetrics {
    /// Every interactive control has at least this hit region (R20).
    public static let hitRegion: CGFloat = 44
    public static let controlHeightSm: CGFloat = 28
    public static let controlHeightMd: CGFloat = 32
    public static let hairline: CGFloat = 1
    /// Rows and sections draw their own hairlines, so stacks add no gap between them.
    public static let flush: CGFloat = 0
    public static let focusRing: CGFloat = 2
    public static let checkbox: CGFloat = 16
    public static let statusDot: CGFloat = 8
    /// A skeleton that has run this long offers a Retry.
    public static let slowLoadSeconds: Double = 4
}

public enum TLControlSize: Sendable {
    case sm, md

    var height: CGFloat { self == .sm ? TLMetrics.controlHeightSm : TLMetrics.controlHeightMd }
    var horizontalPadding: CGFloat { self == .sm ? Theme.spacing2 : Theme.spacing3 }
}

/// Opacity-only pulse for skeletons and loading labels. It stays still under
/// Reduce Motion (`Motion.animation(.ambient)` is nil there).
private struct PulseKey: Hashable {
    let active: Bool
    let reduced: Bool
}

struct TLPulse: ViewModifier {
    let active: Bool
    @State private var dim = false
    @Environment(\.accessibilityReduceMotion) private var systemReduces
    @Environment(\.appReducesMotion) private var appReduces

    func body(content: Content) -> some View {
        content
            .opacity(dim ? 0.45 : 1)
            .task(id: PulseKey(active: active, reduced: systemReduces || appReduces)) {
                guard active, let animation = Motion.animation(.ambient, reduceMotion: systemReduces || appReduces) else {
                    dim = false
                    return
                }
                withAnimation(animation) { dim = true }
            }
    }
}

extension View {
    func tlPulse(_ active: Bool) -> some View { modifier(TLPulse(active: active)) }
}
#endif
