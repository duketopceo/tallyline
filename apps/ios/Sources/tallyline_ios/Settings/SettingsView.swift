#if os(iOS)
import SwiftUI
import UIKit
import TallylineCore
import TallylineDesign

/// Settings, as a sheet from the profile button: hairline groups of rows, every
/// toggle with a note saying what it does.
struct SettingsView: View {
    var session: SessionModel
    let credential: DeviceCredential
    /// Injected so each capability combination can be shown and tested.
    var channel: BuildChannel = .current
    @Environment(\.dismiss) private var dismiss
    @State private var confirmSignOut = false

    var body: some View {
        NavigationStack {
            SettingsPage {
                SettingsGroup {
                    SettingsLink {
                        AccountView(session: session, credential: credential)
                    } label: {
                        HStack(spacing: Theme.spacing3) {
                            Text(Initials.from(session.me?.name))
                                .font(.tl(.headline))
                                .foregroundStyle(Theme.ink)
                                .frame(width: 44, height: 44)
                                .background(Theme.surface3, in: Circle())
                                .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: Theme.spacing1) {
                                Text(session.me?.name ?? "Account").font(.tl(.body)).foregroundStyle(Theme.ink)
                                Text(credential.workspaceName).font(.tl(.caption)).foregroundStyle(Theme.inkMuted)
                            }
                        }
                    }
                    if !session.workspaceChoices.isEmpty {
                        SettingsLink {
                            WorkspacesView(session: session, credential: credential)
                        } label: {
                            ValueRow("Workspace", value: credential.workspaceName)
                        }
                    }
                }
                SettingsGroup {
                    SettingsLink("Appearance") { AppearanceView() }
                    SettingsLink("Notifications") { NotificationSettingsView(push: .shared) }
                    SettingsLink {
                        SyncView(session: session)
                    } label: {
                        ValueRow("Sync", value: syncSummary)
                    }
                    SettingsLink("Agents") { AgentsView(session: session, credential: credential) }
                    if !iconNames.isEmpty {
                        SettingsLink("App icon") { AppIconView(names: iconNames) }
                    }
                    SettingsLink("About") { AboutView(session: session, credential: credential) }
                    if channel.offersFeedback {
                        SettingsAction(title: "Send TestFlight feedback") {
                            // Opens TestFlight, where a screenshot and note go to the team.
                            if let url = URL(string: "itms-beta://") { UIApplication.shared.open(url) }
                        }
                    }
                }
                SettingsGroup {
                    SettingsAction(title: "Sign out", role: .destructive) { confirmSignOut = true }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { TLIconButton(systemName: "checkmark", label: "Done") { dismiss() } }
            }
            .confirmationDialog("Sign out of \(credential.workspaceName)?", isPresented: $confirmSignOut, titleVisibility: .visible) {
                Button("Sign out", role: .destructive) {
                    Task {
                        await PushCenter.shared.unregister()
                        session.signOut()
                    }
                }
            } message: {
                Text("Changes that have not sent yet are discarded.")
            }
            .task { await session.loadMe() }
        }
    }

    /// Alternate icons the build declares. Empty, so no row, until they ship.
    private var iconNames: [String] {
        guard UIApplication.shared.supportsAlternateIcons else { return [] }
        return AlternateIcons.declared(in: Bundle.main.infoDictionary)
    }

    private var syncSummary: String {
        let parked = session.offline.count(.parked)
        if parked > 0 { return "\(parked) need you" }
        let waiting = session.offline.entries.count
        return waiting == 0 ? "All sent" : "\(waiting) waiting"
    }
}
#endif
