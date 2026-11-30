#if os(iOS)
import SwiftUI
import TallylineCore
import TallylineDesign

/// What the preview row and the root view read. One place for the keys.
enum AppearanceKey {
    static let theme = "appearance"
    static let density = "density"
    static let glintReduced = "glintReduced"
    static let reduceMotion = "reduceAppMotion"
    static let pulse = "pulseAnimation"
}

struct AppearanceView: View {
    @AppStorage(AppearanceKey.theme) private var theme = SilverLiningAppearance.system.rawValue
    @AppStorage(AppearanceKey.density) private var density = Density.comfortable.rawValue
    @AppStorage(AppearanceKey.glintReduced) private var glintReduced = false
    @AppStorage(AppearanceKey.reduceMotion) private var reduceMotion = false
    @AppStorage(AppearanceKey.pulse) private var pulse = true

    var body: some View {
        SettingsPage {
            SettingsGroup(header: "Preview") {
                IssueRowView(issue: .appearanceSample)
                    .environment(\.density, Density(rawValue: density) ?? .comfortable)
                    .environment(\.glintReduced, glintReduced)
                    .padding(.horizontal, Theme.spacing3)
            }
            SettingsGroup(footer: "Compact fits more rows on screen by trimming their spacing.") {
                VStack(alignment: .leading, spacing: Theme.spacing3) {
                    TLPicker("Theme", selection: $theme, options: SilverLiningAppearance.allCases.map(\.rawValue)) { raw in
                        SilverLiningAppearance(rawValue: raw)?.label ?? raw
                    }
                    TLPicker("Density", selection: $density, options: Density.allCases.map(\.rawValue)) { raw in
                        Density(rawValue: raw)?.label ?? raw
                    }
                }
                .padding(Theme.spacing3)
            }
            SettingsGroup(footer: "Draws the agent star in grey instead of its colour.") {
                TLRow { Toggle("Grey agent marker", isOn: $glintReduced).toggleStyle(TLToggleStyle()) }
            }
            SettingsGroup(
                header: "Motion",
                footer: "Tallyline already follows the system Reduce Motion setting. These only add to it: fades instead of slides, and a still agent marker."
            ) {
                TLRow { Toggle("Reduce app motion", isOn: $reduceMotion).toggleStyle(TLToggleStyle()) }
                TLRow { Toggle("Pulse animation", isOn: $pulse).toggleStyle(TLToggleStyle()) }
            }
        }
        .navigationTitle("Appearance")
        .navigationBarTitleDisplayMode(.inline)
    }
}

private extension Issue {
    static let appearanceSample = Issue(
        id: "sample", key: "ENG-42", number: 42, title: "Retry the webhook delivery when the endpoint times out", description: nil,
        state: .inReview, priority: .high, estimate: nil, dueDate: nil, assigneeType: "agent", assigneeId: "a",
        delegateType: nil, delegateId: nil, creatorType: "agent", creatorId: nil, projectId: nil, cycleId: nil, parentId: nil,
        source: "web", occurrenceCount: 2, createdAt: Date(timeIntervalSince1970: 0), updatedAt: Date().addingTimeInterval(-3600)
    )
}
#endif
