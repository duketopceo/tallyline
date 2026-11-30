#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// A month grid with a lane each for cycles, projects and milestones. Counts
/// come from the server's roadmap summary; the today marker follows the
/// device's calendar.
struct RoadmapView: View {
    var workspace: WorkspaceModel
    /// Limits the grid to one project and its milestones: the roadmap that opens from a project's Follow header.
    var scopeProjectId: String?
    let onOpenProject: (Project) -> Void

    @ScaledMetric(relativeTo: .body) private var monthWidth: CGFloat = 132
    @ScaledMetric(relativeTo: .body) private var rowHeight: CGFloat = 52
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.accessibilityReduceMotion) private var systemReducesMotion
    @Environment(\.appReducesMotion) private var appReducesMotion

    private var projects: [Project] {
        guard let scopeProjectId else { return workspace.projects }
        return workspace.projects.filter { $0.id == scopeProjectId }
    }

    private var milestones: [Milestone] {
        guard let scopeProjectId else { return workspace.milestones }
        return workspace.milestones.filter { $0.projectId == scopeProjectId }
    }

    /// Cycles belong to teams, not projects, so a project's roadmap has none.
    private var cycles: [Cycle] { scopeProjectId == nil ? workspace.cycles : [] }

    private var spans: [RoadmapSpan] {
        RoadmapLayout.spans(projects: projects, milestones: milestones, cycles: cycles, summary: workspace.summary)
    }

    var body: some View {
        if projects.isEmpty && milestones.isEmpty && cycles.isEmpty {
            ScrollView { TLEmptyState(title: "Nothing scheduled", message: "Projects, cycles and milestones with dates appear here.") }
        } else {
            grid(spans: spans)
        }
    }

    private func grid(spans: [RoadmapSpan]) -> some View {
        let months = RoadmapLayout.months(for: spans)
        let width = CGFloat(months.count) * monthWidth
        let today = CGFloat(RoadmapLayout.position(of: Date(), in: months)) * monthWidth
        return ScrollViewReader { proxy in
            ScrollView([.horizontal, .vertical]) {
                LazyVStack(alignment: .leading, spacing: FollowLayout.flush, pinnedViews: [.sectionHeaders]) {
                    Section {
                        ForEach(RoadmapSpan.Lane.allCases, id: \.self) { lane in
                            let laneSpans = spans.filter { $0.lane == lane }
                            if !laneSpans.isEmpty {
                                Text(lane.title)
                                    .font(.tl(.caption))
                                    .foregroundStyle(Theme.inkMuted)
                                    .padding(.leading, Theme.spacing3)
                                    .padding(.vertical, Theme.spacing2)
                                    .accessibilityAddTraits(.isHeader)
                                ForEach(laneSpans) { span in
                                    bar(span, months: months)
                                }
                            }
                        }
                    } header: {
                        monthHeader(months)
                    }
                }
                .frame(width: width, alignment: .leading)
                .background(alignment: .topLeading) { gridLines(months) }
                .overlay(alignment: .topLeading) {
                    Rectangle()
                        .fill(Theme.accent)
                        .frame(width: 1.5)
                        .offset(x: today)
                        .id("today")
                        .accessibilityHidden(true)
                }
            }
            .scrollTargetBehavior(MilestoneSnap(
                offsets: RoadmapSnap.offsets(spans: spans, months: months, monthWidth: Double(monthWidth)),
                enabled: !(systemReducesMotion || appReducesMotion)
            ))
            .onAppear { proxy.scrollTo("today", anchor: .center) }
        }
        .background(Theme.canvas)
    }

    private func monthHeader(_ months: [Date]) -> some View {
        HStack(spacing: FollowLayout.flush) {
            ForEach(months, id: \.self) { month in
                Text(month, format: .dateTime.month(.abbreviated).year(.twoDigits))
                    .font(.tl(.monoSm))
                    .monospacedDigit()
                    .foregroundStyle(Theme.inkMuted)
                    .frame(width: monthWidth, alignment: .leading)
                    .padding(.leading, Theme.spacing2)
                    .padding(.vertical, Theme.spacing2)
            }
        }
        .background(Theme.surface1)
    }

    private func gridLines(_ months: [Date]) -> some View {
        HStack(spacing: FollowLayout.flush) {
            ForEach(months, id: \.self) { _ in
                Rectangle().fill(Theme.liningFaint).frame(width: 1)
                Spacer(minLength: 0).frame(width: monthWidth - 1)
            }
        }
    }

    @ViewBuilder
    private func bar(_ span: RoadmapSpan, months: [Date]) -> some View {
        let x = CGFloat(RoadmapLayout.position(of: span.start, in: months)) * monthWidth
        let rawWidth = CGFloat(RoadmapLayout.position(of: span.end, in: months)) * monthWidth - x
        let isPoint = span.lane == .milestones
        let width = isPoint ? 0 : max(rawWidth, 72)
        let content = HStack(spacing: Theme.spacing2) {
            if let done = span.done, let total = span.total {
                ProgressRing(done: done, total: total)
            }
            Text(span.title)
                .font(.tl(.caption))
                .foregroundStyle(Theme.ink)
                .lineLimit(dynamicTypeSize.isAccessibilitySize ? nil : 1)
        }
        .padding(.horizontal, Theme.spacing2)
        // A minimum, not a fixed width: a title longer than its span widens the bar
        // instead of clipping.
        .frame(minWidth: isPoint ? nil : width, alignment: .leading)
        .frame(minHeight: rowHeight - Theme.spacing2, alignment: .leading)
        .background(isPoint ? Theme.surface3 : Theme.surface2, in: RoundedRectangle(cornerRadius: Theme.radiusLg))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusLg).strokeBorder(Theme.lining, lineWidth: 1))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label(span))

        let target = project(for: span)
        Group {
            if let target {
                Button { onOpenProject(target) } label: { content }
            } else {
                content
            }
        }
        .modifier(EdgeFade(enabled: !(systemReducesMotion || appReducesMotion)))
        .offset(x: x)
        .frame(width: CGFloat(months.count) * monthWidth, alignment: .leading)
        .frame(minHeight: rowHeight, alignment: .leading)
    }

    private func project(for span: RoadmapSpan) -> Project? {
        let id: String?
        if span.id.hasPrefix("project:") {
            id = String(span.id.dropFirst("project:".count))
        } else if span.id.hasPrefix("milestone:") {
            let mid = String(span.id.dropFirst("milestone:".count))
            id = workspace.milestones.first { $0.id == mid }?.projectId
        } else {
            id = nil
        }
        return workspace.projects.first { $0.id == id }
    }

    private func label(_ span: RoadmapSpan) -> String {
        var parts = [span.lane.title.dropLast().description, span.title]
        if let done = span.done, let total = span.total { parts.append("\(done) of \(total) done") }
        parts.append(span.start.formatted(date: .abbreviated, time: .omitted))
        if span.end != span.start { parts.append("to \(span.end.formatted(date: .abbreviated, time: .omitted))") }
        return parts.joined(separator: ", ")
    }
}

/// Bars fade as they leave the visible edge. Off under Reduce Motion.
private struct EdgeFade: ViewModifier {
    let enabled: Bool

    func body(content: Content) -> some View {
        if enabled {
            content.scrollTransition(axis: .horizontal) { view, phase in
                view.opacity(phase.isIdentity ? 1 : 0.4)
            }
        } else {
            content
        }
    }
}

/// Horizontal scrolling comes to rest on a milestone column (or the grid's
/// start). The settle is the system's own deceleration, which is motion, so
/// under Reduce Motion (system or the app's own switch) the scroll stays free.
private struct MilestoneSnap: ScrollTargetBehavior {
    let offsets: [Double]
    let enabled: Bool

    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        guard enabled, offsets.count > 1 else { return }
        let maxX = max(0, context.contentSize.width - context.containerSize.width)
        target.rect.origin.x = CGFloat(RoadmapSnap.settle(Double(target.rect.origin.x), among: offsets, maxOffset: Double(maxX)))
    }
}
#endif
