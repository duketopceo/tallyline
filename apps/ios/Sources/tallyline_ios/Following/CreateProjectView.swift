#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Name a project and create it. Everything else takes the server's default.
struct CreateProjectView: View {
    var session: SessionModel
    let credential: DeviceCredential
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var error: String?
    @State private var saving = false
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Form {
                TextField("Project name", text: $name)
                    .focused($focused)
                if let error { Text(error).foregroundStyle(Theme.urgent) }
            }
            .navigationTitle("New project")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { TLIconButton(systemName: "xmark", label: "Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    TLIconButton(systemName: "checkmark", label: "Create") { Task { await create() } }
                        .disabled(saving || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
            .task { focused = true }
        }
        .presentationDetents([.medium])
    }

    private func create() async {
        guard let client = session.client else { return }
        saving = true
        defer { saving = false }
        do {
            _ = try await client.createProject(ws: credential.workspaceSlug, name: name.trimmingCharacters(in: .whitespacesAndNewlines))
            await session.workspace.refresh(client: client, workspaceSlug: credential.workspaceSlug)
            dismiss()
        } catch let APIClientError.http(_, _, message) {
            self.error = message ?? "The server could not create the project."
        } catch {
            self.error = "You're offline. Try again when you're back."
        }
    }
}
#endif
