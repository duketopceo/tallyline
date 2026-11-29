#if os(iOS)
import SwiftUI

/// A labelled text field, single or multi-line. The label sits above the field
/// (it is never a placeholder); helper or error text sits below. Invalid shows
/// the bright lining and the message in the urgent colour. Validation runs when
/// the caller decides (on blur); the field only displays `error`.
public struct TLField: View {
    private let label: String
    private let prompt: String?
    private let helper: String?
    private let error: String?
    private let isMultiline: Bool
    private let isReadOnly: Bool
    @Binding private var text: String
    @FocusState private var focused: Bool
    @Environment(\.isEnabled) private var isEnabled

    public init(_ label: String, text: Binding<String>, prompt: String? = nil, helper: String? = nil, error: String? = nil, isMultiline: Bool = false, isReadOnly: Bool = false) {
        self.label = label
        self._text = text
        self.prompt = prompt
        self.helper = helper
        self.error = error
        self.isMultiline = isMultiline
        self.isReadOnly = isReadOnly
    }

    /// VoiceOver reads the typed text as the value, then this: the error (as
    /// invalid) or the helper.
    private var hint: String {
        if let error { return "Invalid. \(error)" }
        return helper ?? ""
    }

    private var border: Color {
        if error != nil { return Theme.liningBright }
        if !isEnabled { return Theme.liningFaint }
        return focused ? Theme.liningStrong : Theme.lining
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            Text(label)
                .font(.tl(.caption))
                .foregroundStyle(isEnabled ? Theme.inkSubtle : Theme.inkDisabled)
            field
                .font(.tl(.body))
                .foregroundStyle(isEnabled ? Theme.ink : Theme.inkDisabled)
                .tint(Theme.accent)
                .padding(.horizontal, Theme.spacing3)
                .padding(.vertical, Theme.spacing2)
                .frame(minHeight: TLMetrics.hitRegion, alignment: .topLeading)
                .background(RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous).fill(Theme.surface1))
                .overlay(RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous).strokeBorder(border, lineWidth: TLMetrics.hairline))
                .overlay {
                    if focused {
                        RoundedRectangle(cornerRadius: Theme.radiusSm, style: .continuous)
                            .strokeBorder(Theme.accent, lineWidth: TLMetrics.focusRing)
                            .padding(-TLMetrics.focusRing)
                    }
                }
                .contentShape(Rectangle())
                .onTapGesture { if !isReadOnly { focused = true } }
                .motion(.quick, value: focused)
            if let error {
                Text(error)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.urgent)
                    .accessibilityIdentifier("tl-field-error")
            } else if let helper {
                Text(helper)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkSubtle)
            }
        }
    }

    @ViewBuilder
    private var field: some View {
        if isReadOnly {
            Text(text)
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else if isMultiline {
            TextField("", text: $text, prompt: prompt.map { Text($0).foregroundStyle(Theme.inkSubtle) }, axis: .vertical)
                .lineLimit(3...8)
                .focused($focused)
                .accessibilityLabel(label)
                .accessibilityHint(hint)
                .accessibilityValue(Text(text))
        } else {
            TextField("", text: $text, prompt: prompt.map { Text($0).foregroundStyle(Theme.inkSubtle) })
                .focused($focused)
                .accessibilityLabel(label)
                .accessibilityHint(hint)
                .accessibilityValue(Text(text))
        }
    }
}
#endif
