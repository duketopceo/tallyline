#if os(iOS)
import SwiftUI
import UIKit
import TallylineCore
import TallylineDesign

/// Issues grouped by state, with pull-to-refresh and delta reloads. Swipe
/// right to move forward, swipe left to take it, long-press for the rest.
struct IssueListView: View {
    var session: SessionModel
    let credential: DeviceCredential
    let state: IssueState?
    @State private var error: String?
    @State private var actionError: String?
    @State private var showCreate = false
    @State private var hasLoaded = false
    @State private var committedSwipes = 0
    @Namespace private var zoom
    @Environment(\.horizontalSizeClass) private var sizeClass
    /// The open issue on iPad. Survives rotation and Stage Manager resizes.
    @SceneStorage("selectedIssueKey") private var selectedKey: String?
    private var isRegular: Bool { sizeClass == .regular }

    private var issues: [Issue] {
        session.offline.cachedIssues(workspaceSlug: credential.workspaceSlug, state: state)
    }

    private var actions: IssueActions { IssueActions(session: session, credential: credential) }

    var body: some View {
        if isRegular {
            NavigationSplitView {
                content
            } detail: {
                if let key = selectedKey, let issue = session.offline.cachedIssue(key: key) {
                    NavigationStack {
                        IssueDetailView(session: session, credential: credential, issue: issue)
                    }
                    .id(key)
                } else {
                    TLEmptyState(title: "Select an issue", message: "Pick one from the list to see its details.")
                }
            }
        } else {
            NavigationStack { content.navigationDestination(for: Issue.self) { issue in
                IssueDetailView(session: session, credential: credential, issue: issue)
                    .navigationTransition(.zoom(sourceID: issue.id, in: zoom))
            } }
        }
    }

    private var content: some View {
        Group {
            if issues.isEmpty, let error {
                ScrollView {
                    TLErrorState(title: "Couldn't load", reason: error) { Task { await reload() } }
                        .padding(Theme.spacing3)
                }
            } else if issues.isEmpty, !hasLoaded {
                ScrollView { TLSkeleton(rows: 6) }
            } else if issues.isEmpty {
                ScrollView { TLEmptyState(title: "Nothing here", message: "No issues in this list.") }
            } else {
                list
            }
        }
        .navigationTitle(state?.displayName ?? "Issues")
        .toolbar {
            ProfileToolbarItem(session: session)
            ToolbarItem(placement: .topBarTrailing) {
                TLIconButton(systemName: "plus", label: "New issue") { showCreate = true }
                    .keyboardShortcut("n", modifiers: .command)
            }
            ToolbarItem(placement: .topBarLeading) {
                TLIconButton(systemName: "arrow.clockwise", label: "Refresh") { Task { await reload() } }
                    .keyboardShortcut("r", modifiers: .command)
            }
        }
        .refreshable { await reload() }
        .task { await reload() }
        .sheet(isPresented: $showCreate) {
            CreateIssueView(session: session, credential: credential) { await reload() }
        }
        .sensoryFeedback(.impact(weight: .light), trigger: committedSwipes)
    }

    private var list: some View {
        List(selection: isRegular ? $selectedKey : .constant(nil)) {
            if error != nil || !session.offline.isOnline {
                Label("Offline. Showing issues saved on this phone.", systemImage: "wifi.slash")
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let actionError {
                Label(actionError, systemImage: "exclamationmark.triangle")
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.urgent)
                    .fixedSize(horizontal: false, vertical: true)
            }
            ForEach(IssueGrouping.sections(issues), id: \.state) { section in
                Section {
                    ForEach(section.issues) { issue in
                        row(issue)
                    }
                } header: {
                    if state == nil {
                        Text(section.state.displayName)
                            .font(.tl(.caption))
                            .foregroundStyle(Theme.inkMuted)
                    }
                }
            }
        }
        .motion(.standard, value: issues.map(\.state))
        .onKeyPress(.space) {
            // Space moves the selected issue to its next state, where one is legal.
            guard isRegular, let key = selectedKey, let issue = session.offline.cachedIssue(key: key), let next = issue.state.forward else { return .ignored }
            run { await actions.move(issue, to: next) }
            return .handled
        }
        // VoiceOver rotors: jump straight to what needs attention.
        .accessibilityRotor("Urgent and high") {
            ForEach(issues.filter { $0.priority == .urgent || $0.priority == .high }) { issue in
                AccessibilityRotorEntry(IssueSpeech.label(issue), id: issue.id)
            }
        }
        .accessibilityRotor("In review") {
            ForEach(issues.filter { $0.state == .inReview }) { issue in
                AccessibilityRotorEntry(IssueSpeech.label(issue), id: issue.id)
            }
        }
        .accessibilityRotor("Agent work") {
            ForEach(issues.filter { $0.creatorType == "agent" }) { issue in
                AccessibilityRotorEntry(IssueSpeech.label(issue), id: issue.id)
            }
        }
        .modifier(BlockedRotor(issues: issues))
    }

    private func row(_ issue: Issue) -> some View {
        rowLabel(issue)
            .swipeActions(edge: .leading, allowsFullSwipe: true) {
                if let next = issue.state.forward {
                    Button { run { await actions.move(issue, to: next) } } label: {
                        Label(next.displayName, systemImage: StateGlyph.symbol(for: next))
                    }
                    .tint(Theme.accent)
                }
            }
            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                if issue.assigneeId != credential.userId {
                    Button { run { await actions.assignToMe(issue) } } label: {
                        Label("Assign to me", systemImage: "person.crop.circle.badge.checkmark")
                    }
                    .tint(Theme.neutral)
                }
            }
            .contextMenu {
                Button { UIPasteboard.general.string = issue.key } label: {
                    Label("Copy key", systemImage: "doc.on.doc")
                }
                if let link = IssueLink.copyable(issue) {
                    Button { UIPasteboard.general.string = link } label: {
                        Label("Copy link", systemImage: "link")
                    }
                }
                if issue.assigneeId != credential.userId {
                    Button { run { await actions.assignToMe(issue) } } label: {
                        Label("Assign to me", systemImage: "person.crop.circle.badge.checkmark")
                    }
                }
                if !issue.state.transitions.isEmpty {
                    Menu("Change state", systemImage: "arrow.triangle.swap") {
                        ForEach(issue.state.transitions, id: \.self) { next in
                            Button { run { await actions.move(issue, to: next) } } label: {
                                Label(next.displayName, systemImage: StateGlyph.symbol(for: next))
                            }
                        }
                    }
                }
            }
    }

    @ViewBuilder
    private func rowLabel(_ issue: Issue) -> some View {
        if isRegular {
            IssueRowView(issue: issue).tag(issue.key).hoverEffect(.highlight)
        } else {
            NavigationLink(value: issue) { IssueRowView(issue: issue) }
                .matchedTransitionSource(id: issue.id, in: zoom)
        }
    }

    /// Runs a write, counts the swipe for haptics, and shows a refusal inline.
    private func run(_ write: @escaping () async -> SubmitOutcome) {
        committedSwipes += 1
        Task {
            if case .rejected(let reason) = await write() {
                actionError = reason
            } else {
                actionError = nil
            }
        }
    }

    private func reload() async {
        defer { hasLoaded = true }
        do {
            try await session.offline.syncIssues(workspaceSlug: credential.workspaceSlug)
            await session.workspace.refresh(client: session.client, workspaceSlug: credential.workspaceSlug)
            error = nil
        } catch let APIClientError.http(_, _, message) {
            self.error = message ?? "The server could not load this list."
        } catch {
            self.error = "You're offline"
        }
    }
}

/// An issue key to open in a sheet (deep links and shortcuts).
struct OpenIssueKey: Identifiable {
    let id: String
}
#endif
