#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Settings > Workspace: switch between the workspaces this phone is paired
/// with. Reached only when the person belongs to more than one.
struct WorkspacesView: View {
    var session: SessionModel
    let credential: DeviceCredential
    @State private var pairing = false
    @State private var switched = 0

    var body: some View {
        SettingsPage {
            SettingsGroup(footer: "Each workspace keeps its own issues and unsent changes on this phone. Unsent changes wait for their own workspace.") {
                ForEach(session.workspaceChoices) { choice in
                    if choice.isPaired {
                        TLRow(isSelected: choice.isCurrent, action: {
                            if session.switchWorkspace(to: choice.slug) { switched += 1 }
                        }) {
                            row(choice)
                        }
                    } else {
                        TLRow { row(choice) }
                    }
                }
            }
            SettingsGroup(
                footer: session.lastError ?? "A workspace marked not paired needs a pairing code from Settings > Devices on the web.",
                footerTint: session.lastError == nil ? Theme.inkMuted : Theme.urgent
            ) {
                SettingsAction(title: "Pair another workspace") { pairing = true }
            }
        }
        .navigationTitle("Workspace")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(isPresented: $pairing) {
            PairView(session: session, serverURL: credential.serverURL)
        }
        .onChange(of: credential.workspaceSlug) { _, _ in pairing = false }
        .onAppear { session.clearError() }
        .sensoryFeedback(.selection, trigger: switched)
    }

    private func row(_ choice: WorkspaceChoice) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: Theme.spacing1) {
                Text(choice.name).font(.tl(.body)).foregroundStyle(Theme.ink)
                Text(choice.isPaired ? choice.role.capitalized : "Not paired on this phone")
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
            }
            Spacer()
            if choice.isCurrent {
                Image(systemName: "checkmark")
                    .foregroundStyle(Theme.accent)
                    .accessibilityHidden(true)
            }
        }
    }
}
#endif
