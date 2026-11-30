#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// Plans with expandable units. A plan opens when it has work in flight.
struct FollowPlansSection: View {
    let feed: FollowFeed
    let now: Date
    let actions: FollowActions
    @State private var collapsed: Set<String> = []

    var body: some View {
        TLSection("Plans", count: feed.plans.count) {
            if feed.plans.isEmpty {
                TLEmptyState(
                    title: "No plan",
                    message: "No plan imported for this project. Import a ce-plan document with tallyline import-plan <path> --project <name> --scope <SCOPE> or the import_plan MCP tool.",
                    isCompact: true
                )
            } else {
                ForEach(feed.plans) { section in planView(section) }
            }
        }
    }

    private func isOpen(_ section: FollowPlanSection) -> Bool { !collapsed.contains(section.id) }

    @ViewBuilder
    private func planView(_ section: FollowPlanSection) -> some View {
        let open = isOpen(section)
        TLRow(action: {
            if open { collapsed.insert(section.id) } else { collapsed.remove(section.id) }
        }) {
            HStack(alignment: .top, spacing: Theme.spacing2) {
                VStack(alignment: .leading, spacing: Theme.spacing1) {
                    Text(section.plan.title)
                        .font(.tl(.bodyStrong))
                        .foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(section.plan.path)
                        .font(.tl(.monoSm))
                        .foregroundStyle(Theme.inkSubtle)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(importLine(section))
                        .font(.tl(.monoSm))
                        .monospacedDigit()
                        .foregroundStyle(Theme.inkSubtle)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: Theme.spacing2)
                Image(systemName: open ? "chevron.up" : "chevron.down")
                    .font(.tl(.caption))
                    .foregroundStyle(Theme.inkSubtle)
                    .accessibilityHidden(true)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(section.plan.title), \(section.doneCount) of \(section.units.count) units done, \(open ? "expanded" : "collapsed")")
        }
        if open {
            ForEach(section.units) { unit in
                TLRow(action: { actions.select(.unit(planPath: unit.planPath, unitId: unit.unit.id)) }) {
                    FollowAdaptiveRow {
                        Text(unit.label)
                            .font(.tl(.body))
                            .foregroundStyle(Theme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: Theme.spacing2)
                        FollowBadgeView(badge: unit.badge)
                    }
                    .padding(.leading, Theme.spacing3)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(unit.speech)
                }
            }
        }
    }

    private func importLine(_ section: FollowPlanSection) -> String {
        guard let sha = section.importSha, let imported = section.plan.latestImport else { return "No import record" }
        return "Imported \(sha) \(FollowFormat.ago(imported.importedAt, now: now))"
    }
}
#endif
