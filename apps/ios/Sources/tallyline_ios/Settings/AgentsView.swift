#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// The workspace's agents, what they are doing, and which one new issues go to.
struct AgentsView: View {
    var session: SessionModel
    let credential: DeviceCredential
    @AppStorage("defaultAgentId") private var defaultAgent = ""
    @State private var agents: [Agent] = []
    @State private var loaded = false
    @State private var error: String?

    private var issues: [Issue] {
        session.offline.cachedIssues(workspaceSlug: credential.workspaceSlug, state: nil)
    }

    var body: some View {
        SettingsPage {
            if agents.isEmpty {
                if let error {
                    TLErrorState(title: "Couldn't load agents", reason: error) { Task { await load() } }
                        .padding(Theme.spacing3)
                } else if loaded {
                    TLEmptyState(title: "No agents", message: "No agents are connected to this workspace.")
                } else {
                    TLSkeleton(rows: 3)
                }
            } else {
                SettingsGroup {
                    ForEach(agents) { agent in
                        SettingsLink {
                            AgentActivityView(agent: agent, issues: issues.filter { $0.assigneeId == agent.id })
                        } label: {
                            row(agent)
                        }
                    }
                }
                SettingsGroup(footer: "New issues start assigned to this agent. You can change it on any issue.") {
                    TLPicker("Default agent", selection: $defaultAgent, options: [""] + agents.map(\.id)) { id in
                        agents.first { $0.id == id }?.name ?? "None"
                    }
                    .padding(Theme.spacing3)
                }
            }
        }
        .navigationTitle("Agents")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        error = nil
        loaded = false
        guard let client = session.client else {
            error = "You are signed out."
            return
        }
        do {
            agents = try await client.agents(ws: credential.workspaceSlug)
            loaded = true
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func row(_ agent: Agent) -> some View {
        let mine = issues.filter { $0.assigneeId == agent.id }
        let working = mine.filter { $0.state == .inProgress }.count
        let last = mine.map(\.updatedAt).max()
        return HStack(spacing: Theme.spacing3) {
            Glint(pulsing: working > 0)
            VStack(alignment: .leading, spacing: Theme.spacing1) {
                Text(agent.name).font(.tl(.body)).foregroundStyle(Theme.ink)
                Group {
                    if working > 0 {
                        Text("Working on \(working)")
                    } else if let last {
                        Text("Last active \(last.formatted(.relative(presentation: .named)))")
                    } else {
                        Text(agent.harness ?? "Idle")
                    }
                }
                .font(.tl(.caption))
                .monospacedDigit()
                .foregroundStyle(Theme.inkMuted)
            }
        }
    }
}

/// An agent's issues on this phone, newest first.
struct AgentActivityView: View {
    let agent: Agent
    let issues: [Issue]

    var body: some View {
        List(issues.sorted { $0.updatedAt > $1.updatedAt }) { issue in
            IssueRowView(issue: issue)
        }
        .overlay {
            if issues.isEmpty {
                TLEmptyState(title: "No recent work", message: "\(agent.name) has no issues on this phone.")
            }
        }
        .navigationTitle(agent.name)
        .navigationBarTitleDisplayMode(.inline)
    }
}
#endif
