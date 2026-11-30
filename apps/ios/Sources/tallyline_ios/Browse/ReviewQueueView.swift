#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Review queue: `in_review` issues waiting for a human decision.
struct ReviewQueueView: View {
    var session: SessionModel
    let credential: DeviceCredential
    private var entries: [ReviewQueueEntry] { session.workspace.review }

    @Environment(\.horizontalSizeClass) private var sizeClass
    @SceneStorage("selectedReviewKey") private var selectedKey: String?

    var body: some View {
        if sizeClass == .regular {
            NavigationSplitView {
                content(selection: $selectedKey)
            } detail: {
                if let key = selectedKey {
                    NavigationStack { IssueLoaderView(session: session, credential: credential, key: key) }.id(key)
                } else {
                    TLEmptyState(title: "Select an item", message: "Pick one to review it.")
                }
            }
        } else {
            NavigationStack {
                content(selection: .constant(nil))
                    .navigationDestination(for: ReviewQueueEntry.self) { entry in
                        IssueLoaderView(session: session, credential: credential, key: entry.key)
                    }
            }
        }
    }

    private func content(selection: Binding<String?>) -> some View {
        Group {
            if entries.isEmpty, session.workspace.failed {
                ScrollView {
                    TLErrorState(title: "Could not load the queue", reason: "The review queue did not load. Check your connection.") { Task { await session.refresh() } }
                        .padding(Theme.spacing3)
                }
            } else if entries.isEmpty, session.workspace.fetchedAt == nil {
                ScrollView { TLSkeleton(rows: 4) }
            } else if entries.isEmpty {
                ScrollView { TLEmptyState(title: "Queue clear", message: "Work agents finish lands here for your call.") }
            } else if sizeClass == .regular {
                List(entries, selection: selection) { entry in
                    ReviewRow(entry: entry).tag(entry.key).hoverEffect(.highlight)
                }
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: FollowLayout.flush) {
                        ForEach(entries) { entry in
                            NavigationLink(value: entry) { TLRow { ReviewRow(entry: entry) } }
                                .tlPlainButtonStyle()
                        }
                    }
                }
            }
        }
        .navigationTitle("Review")
        .toolbar { ProfileToolbarItem(session: session) }
        .refreshable { await session.refresh() }
    }
}

/// One review row: the issue and which agent's session put it there. The key
/// and agent line, and the priority and time line, each drop below one another
/// from the largest standard text size up; the title takes every line it needs.
/// (Not `ViewThatFits`: the Dynamic Type audit reports text inside it.)
struct ReviewRow: View {
    let entry: ReviewQueueEntry
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var layout: AnyLayout {
        dynamicTypeSize >= .xxxLarge
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Theme.spacing1))
            : AnyLayout(HStackLayout(spacing: Theme.spacing2))
    }

    var body: some View {
        HStack(alignment: .top, spacing: Theme.spacing3) {
            StateGlyph(state: .inReview).padding(.top, TLMetrics.hairline)
            VStack(alignment: .leading, spacing: Theme.spacing1) {
                layout {
                    HStack(spacing: Theme.spacing2) {
                        keyLabel
                        Glint()
                    }
                    agentLabel
                }
                Text(entry.title)
                    .font(.tl(.body))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(nil)
                    .fixedSize(horizontal: false, vertical: true)
                layout {
                    PriorityGlyph(priority: entry.priority)
                    timeLabel
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(entry.key), \(entry.title), in review from \(entry.agentName)")
    }

    private var keyLabel: some View {
        Text(entry.key).font(.tl(.monoSm)).foregroundStyle(Theme.inkSubtle).fixedSize(horizontal: false, vertical: true)
    }

    private var agentLabel: some View {
        Text(entry.agentName).font(.tl(.caption)).foregroundStyle(Theme.inkMuted).fixedSize(horizontal: false, vertical: true)
    }

    private var timeLabel: some View {
        Text(entry.sessionAt.formatted(.relative(presentation: .numeric, unitsStyle: .abbreviated)))
            .font(.tl(.caption))
            .monospacedDigit()
            .foregroundStyle(Theme.inkSubtle)
            .fixedSize(horizontal: false, vertical: true)
    }
}
#endif
