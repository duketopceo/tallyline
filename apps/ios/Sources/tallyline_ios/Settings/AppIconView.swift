#if os(iOS)
import SwiftUI
import UIKit
import TallylineCore
import TallylineDesign

/// Settings > App icon. Reached only when the build declares alternate icons
/// (`AlternateIcons.declared`); none ship yet, so the row stays hidden.
struct AppIconView: View {
    let names: [String]
    @State private var current = UIApplication.shared.alternateIconName
    @State private var failed = false

    var body: some View {
        SettingsPage {
            SettingsGroup(
                footer: failed ? "Could not change the icon. Try again." : nil,
                footerTint: Theme.urgent
            ) {
                choice("Default", name: nil)
                ForEach(names, id: \.self) { name in choice(name, name: name) }
            }
        }
        .navigationTitle("App icon")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func choice(_ title: String, name: String?) -> some View {
        TLRow(isSelected: current == name, action: {
            Task {
                do {
                    try await UIApplication.shared.setAlternateIconName(name)
                    current = name
                    failed = false
                } catch {
                    failed = true
                }
            }
        }) {
            HStack {
                Text(title).foregroundStyle(Theme.ink)
                Spacer()
                if current == name {
                    Image(systemName: "checkmark").foregroundStyle(Theme.accent).accessibilityHidden(true)
                }
            }
        }
    }
}
#endif
