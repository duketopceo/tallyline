#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Shared shell for the pushed detail screens: a scrolling column that keeps
/// the screen's data fresh and says so when its subject is gone after a refetch.
struct FollowDetailShell<Content: View>: View {
    var session: SessionModel
    let model: FollowModel
    let title: String
    let isGone: Bool
    let goneMessage: String
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: FollowLayout.flush) {
                if let feed = model.feed {
                    if feed.isOffline {
                        Text(feed.offlineLabel())
                            .font(.tl(.monoSm))
                            .monospacedDigit()
                            .foregroundStyle(Theme.inkSubtle)
                            .padding(.horizontal, Theme.spacing3)
                            .padding(.top, Theme.spacing3)
                    }
                    if isGone {
                        TLEmptyState(title: "Not on this project", message: goneMessage, isCompact: false)
                    } else {
                        content
                    }
                } else {
                    TLSkeleton(rows: 4)
                }
            }
            .frame(maxWidth: FollowLayout.maxContentWidth, alignment: .leading)
            .frame(maxWidth: .infinity, alignment: .center)
        }
        .background(Theme.canvas)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ProfileToolbarItem(session: session) }
        .refreshable { await model.refresh(client: session.client) }
    }
}

private func openGitHub(_ urlString: String, _ open: OpenURLAction) {
    guard let url = URL(string: urlString), url.scheme == "https", url.host == "github.com" else { return }
    open(url)
}

// MARK: Run

struct FollowRunDetail: View {
    var session: SessionModel
    let model: FollowModel
    let runId: String
    let actions: FollowActions

    var body: some View {
        let row = model.feed?.run(id: runId)
        FollowDetailShell(
            session: session, model: model, title: row?.run.issueKey ?? "Run",
            isGone: row == nil, goneMessage: "That run is no longer on this project."
        ) {
            if let row, let feed = model.feed {
                detail(row, feed: feed)
            }
        }
        .accessibilityIdentifier("follow-run-detail")
    }

    @ViewBuilder
    private func detail(_ row: FollowRunRow, feed: FollowFeed) -> some View {
        let run = row.run
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            FollowBadgeView(badge: row.badge)
            Text(run.issueTitle)
                .font(.tl(.headline))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: Theme.spacing2) {
                Glint(pulsing: row.isLive && run.status == .active)
                    .accessibilityHidden(true)
                Text(run.agentName)
                    .font(.tl(.body))
                    .foregroundStyle(Theme.inkMuted)
            }
        }
        .padding(Theme.spacing3)
        if run.status == .awaitingInput {
            VStack(alignment: .leading, spacing: Theme.spacing2) {
                Text(run.question ?? "Waiting for input")
                    .font(.tl(.body))
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityIdentifier("follow-run-question")
                Text("Answering a run from the phone is not available yet. Reply from the web app, where the run's timeline and answer field live.")
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkMuted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(Theme.spacing3)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusMd, style: .continuous).strokeBorder(Theme.liningBright, lineWidth: TLMetrics.hairline))
            .padding(.horizontal, Theme.spacing3)
            .padding(.bottom, Theme.spacing3)
        }
        TLSection("Run") {
            FollowFact(label: "Issue", value: run.issueKey, mono: true)
            FollowFact(label: "Started", value: FollowFormat.ago(run.startedAt, now: model.now), mono: true)
            FollowFact(label: "Last activity", value: FollowFormat.ago(run.lastActivityAt, now: model.now), mono: true)
            FollowFact(label: row.isLive || run.status == .awaitingInput ? "Open for" : "Took", value: row.durationText, mono: true)
        }
        TLSection("Open") {
            TLRow(action: { actions.openIssue(run.issueKey) }) {
                Text("Open \(run.issueKey)").foregroundStyle(Theme.ink)
            }
            if let path = run.planPath, let unitId = run.unitId, feed.unit(planPath: path, unitId: unitId) != nil {
                TLRow(action: { actions.select(.unit(planPath: path, unitId: unitId)) }) {
                    Text("Unit \(unitId)").foregroundStyle(Theme.ink)
                }
            }
        }
        let pulls = feed.pullRequests(forRun: run.id)
        if !pulls.isEmpty {
            TLSection("Pull requests", count: pulls.count) {
                ForEach(pulls) { pr in
                    TLRow(action: { actions.select(.pr(repo: pr.pr.repo, number: pr.pr.number)) }) { FollowPRRowView(row: pr) }
                }
            }
        }
    }
}

// MARK: Unit

struct FollowUnitDetail: View {
    var session: SessionModel
    let model: FollowModel
    let planPath: String
    let unitId: String
    let actions: FollowActions

    var body: some View {
        let unit = model.feed?.unit(planPath: planPath, unitId: unitId)
        FollowDetailShell(
            session: session, model: model, title: unit.map { $0.unit.id } ?? "Unit",
            isGone: unit == nil, goneMessage: "That unit is no longer on this project."
        ) {
            if let unit, let feed = model.feed {
                detail(unit, feed: feed)
            }
        }
        .accessibilityIdentifier("follow-unit-detail")
    }

    @ViewBuilder
    private func detail(_ unit: FollowUnitRow, feed: FollowFeed) -> some View {
        let plan = feed.plans.first { $0.plan.path == planPath }?.plan
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            FollowBadgeView(badge: unit.badge)
            Text(unit.label)
                .font(.tl(.headline))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(Theme.spacing3)
        TLSection("Unit") {
            if let plan {
                FollowFact(label: "Plan", value: plan.title)
                FollowFact(label: "Source", value: plan.path, mono: true, spoken: "Plan file \(plan.path)")
            }
            if let phase = unit.unit.phase, !phase.isEmpty { FollowFact(label: "Phase", value: phase) }
            if let key = unit.unit.issueKey {
                TLRow(action: { actions.openIssue(key) }) { Text("Open \(key)").foregroundStyle(Theme.ink) }
            } else {
                FollowFact(label: "Issue", value: "None yet")
            }
        }
        let runs = feed.runs(forUnit: unitId, planPath: planPath)
        TLSection("Runs", count: runs.count) {
            if runs.isEmpty {
                TLEmptyState(title: "No runs", message: "No recent agent runs on this unit.", isCompact: true)
            } else {
                ForEach(runs) { row in
                    TLRow(action: { actions.select(.run(row.id)) }) { FollowRunRowView(row: row, now: model.now) }
                }
            }
        }
        let pulls = feed.pullRequests(forUnit: unitId, planPath: planPath)
        TLSection("Pull requests", count: pulls.count) {
            if pulls.isEmpty {
                TLEmptyState(title: "No pull requests", message: "No pull requests on this unit.", isCompact: true)
            } else {
                ForEach(pulls) { pr in
                    TLRow(action: { actions.select(.pr(repo: pr.pr.repo, number: pr.pr.number)) }) { FollowPRRowView(row: pr) }
                }
            }
        }
    }
}

// MARK: Pull request

struct FollowPRDetail: View {
    var session: SessionModel
    let model: FollowModel
    let repo: String
    let number: Int
    let actions: FollowActions
    @Environment(\.openURL) private var openURL

    var body: some View {
        let row = model.feed?.pullRequest(repo: repo, number: number)
        FollowDetailShell(
            session: session, model: model, title: "#\(number)",
            isGone: row == nil, goneMessage: "That pull request is no longer on this project."
        ) {
            if let row, let feed = model.feed {
                detail(row, feed: feed)
            }
        }
        .accessibilityIdentifier("follow-pr-detail")
    }

    @ViewBuilder
    private func detail(_ row: FollowPRRow, feed: FollowFeed) -> some View {
        VStack(alignment: .leading, spacing: Theme.spacing2) {
            Text(row.pr.title)
                .font(.tl(.headline))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
            FollowAdaptiveRow {
                Text("\(row.pr.repo)#\(row.pr.number)")
                    .font(.tl(.monoSm))
                    .foregroundStyle(Theme.inkSubtle)
                FollowBadgeView(badge: row.state)
            }
        }
        .padding(Theme.spacing3)
        TLSection("Checks") {
            VStack(alignment: .leading, spacing: Theme.spacing2) {
                FollowCIView(status: row.ci)
                if case let .failed(message) = row.ci {
                    Text(message)
                        .font(.tl(.caption))
                        .foregroundStyle(Theme.inkMuted)
                    TLButton("Retry", variant: .secondary, size: .sm, action: actions.retryCI)
                }
            }
            .padding(.horizontal, Theme.spacing3)
            .padding(.bottom, Theme.spacing3)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        if let unit = feed.unit(forPullRequest: row.pr) {
            TLSection("Unit") {
                TLRow(action: { actions.select(.unit(planPath: unit.planPath, unitId: unit.unit.id)) }) {
                    Text(unit.label).foregroundStyle(Theme.ink)
                }
            }
        }
        let runs = row.pr.runIds.compactMap { feed.run(id: $0) }
        if !runs.isEmpty {
            TLSection("Runs", count: runs.count) {
                ForEach(runs) { run in
                    TLRow(action: { actions.select(.run(run.id)) }) { FollowRunRowView(row: run, now: model.now) }
                }
            }
        }
        TLSection("GitHub") {
            TLButton("Open on GitHub", variant: .secondary) { openGitHub(row.pr.url, openURL) }
                .padding(.horizontal, Theme.spacing3)
                .padding(.bottom, Theme.spacing3)
        }
    }
}
#endif
