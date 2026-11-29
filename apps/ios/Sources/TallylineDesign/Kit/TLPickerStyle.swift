#if os(iOS)
import SwiftUI

/// The kit select: input chrome with a chevron, options in the system menu.
/// Native `Picker` appears only through this.
public struct TLPicker<Value: Hashable>: View {
    private let label: String
    private let options: [Value]
    private let title: (Value) -> String
    @Binding private var selection: Value
    @Environment(\.isEnabled) private var isEnabled

    public init(_ label: String, selection: Binding<Value>, options: [Value], title: @escaping (Value) -> String) {
        self.label = label
        self._selection = selection
        self.options = options
        self.title = title
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            Text(label)
                .font(.tl(.caption))
                .foregroundStyle(isEnabled ? Theme.inkSubtle : Theme.inkDisabled)
            Picker(label, selection: $selection) {
                ForEach(options, id: \.self) { option in
                    Text(title(option)).tag(option)
                }
            }
            .pickerStyle(.menu)
            .labelsHidden()
            .font(.tl(.body))
            .tint(Theme.ink)
            .frame(maxWidth: .infinity, minHeight: TLMetrics.hitRegion, alignment: .leading)
            .padding(.horizontal, Theme.spacing3)
            .background(RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous).fill(Theme.surface1))
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous).strokeBorder(isEnabled ? Theme.lining : Theme.liningFaint, lineWidth: TLMetrics.hairline))
            .accessibilityLabel(label)
        }
    }
}
#endif
