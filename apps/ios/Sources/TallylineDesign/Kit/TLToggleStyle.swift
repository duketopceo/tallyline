#if os(iOS)
import SwiftUI

/// The kit checkbox: a 16 pt box with `liningStrong` edge (the control boundary
/// needs 3:1), `accent` fill and an `onAccent` mark when on. The label is
/// required and part of the 44 pt hit region. Apply with
/// `Toggle("Label", isOn:).toggleStyle(TLToggleStyle())`.
public struct TLToggleStyle: ToggleStyle {
    public init() {}

    public func makeBody(configuration: Configuration) -> some View {
        TLToggleBody(configuration: configuration)
    }
}

private struct TLToggleBody: View {
    let configuration: ToggleStyleConfiguration
    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        Button { configuration.isOn.toggle() } label: {
            HStack(alignment: .center, spacing: Theme.spacing3) {
                box
                configuration.label
                    .font(.tl(.body))
                    .foregroundStyle(isEnabled ? Theme.ink : Theme.inkDisabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: TLMetrics.hitRegion)
            .contentShape(Rectangle())
        }
        .buttonStyle(TLPlainButtonStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isToggle)
        .accessibilityValue(configuration.isOn ? Text("On") : Text("Off"))
    }

    private var box: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.radiusXs, style: .continuous)
        return shape
            .fill(configuration.isOn ? (isEnabled ? Theme.accent : Theme.surface3) : Color.clear)
            .overlay(shape.strokeBorder(isEnabled ? Theme.liningStrong : Theme.liningFaint, lineWidth: TLMetrics.hairline))
            .overlay {
                if configuration.isOn {
                    Image(systemName: "checkmark")
                        .font(.tl(.micro))
                        .foregroundStyle(Theme.onAccent)
                        .accessibilityHidden(true)
                }
            }
            .frame(width: TLMetrics.checkbox, height: TLMetrics.checkbox)
            .motion(.quick, value: configuration.isOn)
    }
}
#endif
