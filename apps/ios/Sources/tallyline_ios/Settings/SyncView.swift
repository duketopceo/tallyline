#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Outbox, last sync, and what the phone keeps.
struct SyncView: View {
    var session: SessionModel
    @AppStorage("syncOnCellular") private var cellular = true
    @State private var confirmClear = false
    @State private var bytes = 0

    private var offline: OfflineModel { session.offline }

    var body: some View {
        SettingsPage {
            SettingsGroup(footer: "Changes made offline wait in the outbox and send by themselves when you're back online.") {
                SettingsLink {
                    OutboxView(offline: offline)
                } label: {
                    ValueRow("Outbox") { statusPill }
                }
            }
            SettingsGroup {
                TLRow {
                    ValueRow("Last synced") {
                        if let at = offline.lastSyncedAt {
                            Text(at.formatted(.relative(presentation: .named)))
                        } else {
                            Text("Not yet this launch")
                        }
                    }
                }
                SettingsAction(title: "Sync now") { Task { await session.refresh() } }
            }
            SettingsGroup(
                header: "Cache",
                footer: "Turn cellular off to sync issues only on Wi-Fi. Writes still send whenever there is a connection."
            ) {
                TLRow { ValueRow("Stored on this phone", value: ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)) }
                SettingsAction(title: "Clear cached issues", role: .destructive) { confirmClear = true }
                TLRow { Toggle("Sync on cellular", isOn: $cellular).toggleStyle(TLToggleStyle()) }
            }
        }
        .navigationTitle("Sync")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Clear cached issues?", isPresented: $confirmClear, titleVisibility: .visible) {
            Button("Clear", role: .destructive) {
                offline.clearCache()
                bytes = offline.storageBytes()
                Task { await session.refresh() }
            }
        } message: {
            Text("The next sync loads every issue again. Unsent changes are kept.")
        }
        .task { bytes = offline.storageBytes() }
    }

    @ViewBuilder
    private var statusPill: some View {
        let parked = offline.count(.parked)
        let waiting = offline.entries.count - parked
        if parked > 0 {
            Text("\(parked) need you").foregroundStyle(Theme.urgent)
        } else if waiting > 0 {
            Text("\(waiting) waiting").foregroundStyle(Theme.inkMuted)
        } else {
            Text("All sent").foregroundStyle(Theme.inkMuted)
        }
    }
}

/// Writes saved on the phone that have not reached the server yet.
struct OutboxView: View {
    var offline: OfflineModel

    var body: some View {
        List {
            if offline.entries.isEmpty {
                TLEmptyState(title: "All sent", message: "Changes made offline wait here until they send.")
                    .listRowInsets(EdgeInsets())
            }
            ForEach(OutboxDisplayState.allCases, id: \.self) { state in
                let rows = offline.entries.filter { $0.displayState == state }
                if !rows.isEmpty {
                    Section {
                        ForEach(rows) { entry in row(entry) }
                    } header: {
                        Text(title(state)).font(.tl(.caption))
                    }
                }
            }
        }
        .navigationTitle("Outbox")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if offline.count(.parked) > 0 {
                ToolbarItem(placement: .topBarTrailing) {
                    TLMenu("Outbox actions", size: .sm) {
                        Button("Retry all") { Task { await offline.retryParked() } }
                        Button("Discard parked", role: .destructive) { Task { await offline.discardParked() } }
                    }
                }
            }
        }
        .refreshable { await offline.drain() }
    }

    private func title(_ state: OutboxDisplayState) -> String {
        switch state {
        case .pending: "Waiting to send"
        case .retrying: "Retrying"
        case .parked: "Need you"
        }
    }

    private func row(_ entry: OutboxEntry) -> some View {
        VStack(alignment: .leading, spacing: Theme.spacing1) {
            Text(entry.operation.summary).font(.tl(.body)).foregroundStyle(Theme.ink)
            switch entry.displayState {
            case .pending:
                Text("Waiting to send").font(.tl(.caption)).foregroundStyle(Theme.inkMuted)
            case .retrying:
                Text("Retrying (\(entry.attempts) tries so far)").font(.tl(.caption)).monospacedDigit().foregroundStyle(Theme.inkMuted)
            case .parked:
                if case .failed(let reason) = entry.status {
                    Text(reason).font(.tl(.caption)).foregroundStyle(Theme.urgent)
                }
            }
        }
        .swipeActions {
            Button("Discard", role: .destructive) { Task { await offline.discard(entry.id) } }
            Button("Retry") { Task { await offline.retry(entry.id) } }.tint(Theme.accent)
        }
        .contextMenu {
            Button("Retry") { Task { await offline.retry(entry.id) } }
            Button("Discard", role: .destructive) { Task { await offline.discard(entry.id) } }
        }
    }
}
#endif
