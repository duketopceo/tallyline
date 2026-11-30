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

// MARK: Settings layout
//
// Settings screens are kit ScrollView pages, not `Form`/`List`. On iOS 27 the
// Dynamic Type audit reports plain system text on `Form` and `List` screens
// (a minimal Form of NavigationLinks and a LabeledContent fails; the same rows in
// a ScrollView pass), and flat hairline sections are the kit's grouping anyway.

/// A scrolling page of `SettingsGroup`s.
struct SettingsPage<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) { self.content = content() }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Theme.spacing4) { content }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.bottom, Theme.spacing4)
        }
        .background(Theme.canvas)
    }
}

/// A hairline-ruled run of rows with an optional heading above and note below.
struct SettingsGroup<Content: View>: View {
    private let header: String?
    private let footer: String?
    private let footerTint: Color
    private let content: Content

    init(header: String? = nil, footer: String? = nil, footerTint: Color = Theme.inkMuted, @ViewBuilder content: () -> Content) {
        self.header = header
        self.footer = footer
        self.footerTint = footerTint
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: FollowLayout.flush) {
            if let header {
                Text(header)
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
                    .padding(.horizontal, Theme.spacing3)
                    .padding(.bottom, Theme.spacing1)
                    .accessibilityAddTraits(.isHeader)
            }
            Rectangle().fill(Theme.liningFaint).frame(height: TLMetrics.hairline)
            content
            if let footer {
                Text(footer)
                    .font(.tl(.caption))
                    .foregroundStyle(footerTint)
                    .padding(.horizontal, Theme.spacing3)
                    .padding(.top, Theme.spacing2)
            }
        }
    }
}

/// A row that pushes a screen: label, then a chevron.
struct SettingsLink<Destination: View, Label: View>: View {
    private let destination: () -> Destination
    private let label: Label

    init(@ViewBuilder destination: @escaping () -> Destination, @ViewBuilder label: () -> Label) {
        self.destination = destination
        self.label = label()
    }

    var body: some View {
        NavigationLink {
            destination()
        } label: {
            TLRow {
                HStack(spacing: Theme.spacing2) {
                    label.frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.right")
                        .font(.tl(.caption))
                        .foregroundStyle(Theme.inkSubtle)
                        .accessibilityHidden(true)
                }
            }
        }
        .tlPlainButtonStyle()
    }
}

extension SettingsLink where Label == Text {
    init(_ title: String, @ViewBuilder destination: @escaping () -> Destination) {
        self.init(destination: destination) { Text(title) }
    }
}

/// A tappable row of text: accent for an action, `urgent` for a destructive one.
struct SettingsAction: View {
    let title: String
    var role: ButtonRole?
    var isEnabled = true
    let action: () -> Void

    private var tint: Color {
        guard isEnabled else { return Theme.inkDisabled }
        return role == .destructive ? Theme.urgent : Theme.accent
    }

    var body: some View {
        TLRow(action: action) { Text(title).foregroundStyle(tint) }
            .disabled(!isEnabled)
    }
}

/// A label and its value on one row, stacking at accessibility sizes. Reads to
/// VoiceOver as "title, value".
struct ValueRow<Value: View>: View {
    let title: String
    let value: Value
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(_ title: String, @ViewBuilder value: () -> Value) {
        self.title = title
        self.value = value()
    }

    var body: some View {
        let stacked = dynamicTypeSize.isAccessibilitySize
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Theme.spacing1))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: Theme.spacing3))
        layout {
            Text(title)
            if !stacked { Spacer(minLength: 0) }
            value
                .foregroundStyle(Theme.inkMuted)
                .multilineTextAlignment(stacked ? .leading : .trailing)
        }
        .accessibilityElement(children: .combine)
    }
}

extension ValueRow where Value == Text {
    init(_ title: String, value: String) {
        self.init(title) { Text(value) }
    }
}
#endif
