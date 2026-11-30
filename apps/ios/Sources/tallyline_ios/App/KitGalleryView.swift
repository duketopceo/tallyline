#if os(iOS) && DEBUG
import SwiftUI
import TallylineCore
import TallylineDesign

/// Every kit part in every state on one screen, for the UI audit and the
/// screenshots. Reachable only in fixture mode (`-TallylineFixtureScreen
/// kit-gallery`); compiled out of Release builds.
struct KitGalleryView: View {
    @State private var title = "Reconcile export totals"
    @State private var notes = ""
    @State private var invalid = ""
    @State private var checked = true
    @State private var unchecked = false
    @State private var phase = "Plan"
    @State private var taps = 0

    private let phases = ["Plan", "Build", "Review", "Ship"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Theme.spacing6) {
                Text("Kit gallery")
                    .font(.tl(.display))
                    .foregroundStyle(Theme.ink)
                    .accessibilityAddTraits(.isHeader)
                    .padding(.horizontal, Theme.spacing3)
                fonts
                Text("Taps: \(taps)")
                    .font(.tl(.mono))
                    .foregroundStyle(Theme.ink)
                    .padding(.horizontal, Theme.spacing3)
                    .accessibilityIdentifier("kit-taps")
                buttons
                fields
                controls
                rows
                states
            }
            .padding(.vertical, Theme.spacing4)
        }
        .background(Theme.canvas.ignoresSafeArea())
        .accessibilityIdentifier("kit-gallery")
    }

    private var fonts: some View {
        TLSection("Fonts") {
            VStack(alignment: .leading, spacing: Theme.spacing1) {
                Text(TLFont.resolvedName(.body) ?? "missing")
                    .font(.tl(.body))
                    .accessibilityIdentifier("kit-font-ui")
                Text(TLFont.resolvedName(.mono) ?? "missing")
                    .font(.tl(.mono))
                    .accessibilityIdentifier("kit-font-mono")
                Text("ENG-1204 a1b2c3d 00:42:17")
                    .font(.tl(.mono))
                    .monospacedDigit()
            }
            .foregroundStyle(Theme.ink)
            .padding(.horizontal, Theme.spacing3)
            .padding(.vertical, Theme.spacing2)
        }
    }

    private var buttons: some View {
        TLSection("Buttons") {
            VStack(alignment: .leading, spacing: Theme.spacing2) {
                HStack {
                    TLButton("Create", variant: .primary) { taps += 1 }
                    TLButton("Cancel", variant: .secondary) { taps += 1 }
                    TLButton("Skip", variant: .ghost) { taps += 1 }
                }
                HStack {
                    TLButton("Delete", variant: .danger) { taps += 1 }
                    TLButton("Small", variant: .secondary, size: .sm) { taps += 1 }
                    TLIconButton(systemName: "arrow.clockwise", label: "Refresh") { taps += 1 }
                }
                HStack {
                    TLButton("Save", variant: .primary) {}.disabled(true)
                    TLButton("Save", loadingTitle: "Saving…", variant: .primary, isLoading: true) { taps += 1 }
                }
            }
            .padding(.horizontal, Theme.spacing3)
        }
    }

    private var fields: some View {
        TLSection("Fields") {
            VStack(alignment: .leading, spacing: Theme.spacing3) {
                TLField("Title", text: $title, helper: "Shown in lists and notifications.")
                TLField("Notes", text: $notes, prompt: "What changed and why", isMultiline: true)
                TLField("Branch", text: $invalid, error: "Branch names cannot be empty.")
                TLField("Key", text: .constant("ENG-1204"), isReadOnly: true)
            }
            .padding(.horizontal, Theme.spacing3)
            .padding(.vertical, Theme.spacing2)
        }
    }

    private var controls: some View {
        TLSection("Selection") {
            VStack(alignment: .leading, spacing: Theme.spacing2) {
                Toggle("Notify me when a run needs input", isOn: $checked).toggleStyle(TLToggleStyle())
                Toggle("Include archived", isOn: $unchecked).toggleStyle(TLToggleStyle())
                TLPicker("Phase", selection: $phase, options: phases) { $0 }
                TLMenu("Actions") {
                    Button("Copy link") {}
                    Button("Archive", role: .destructive) {}
                }
            }
            .padding(.horizontal, Theme.spacing3)
            .padding(.vertical, Theme.spacing2)
        }
    }

    private var rows: some View {
        TLSection("Rows", count: 3) {
            VStack(spacing: .zero) {
                TLRow { Text("Reconciliation job") }
                TLRow(isSelected: true) { Text("Export totals") }
                TLRow(action: { taps += 1 }) { Text("Tap to count") }
            }
        }
    }

    private var states: some View {
        TLSection("States") {
            VStack(alignment: .leading, spacing: Theme.spacing3) {
                TLSkeleton(rows: 2, onRetry: {})
                TLEmptyState(title: "No runs yet", message: "Runs appear here when an agent starts work on this project.", actionTitle: "Open plan") {}
                TLEmptyState(title: "", message: "Nothing matches this filter.", actionTitle: "Clear filter", isCompact: true) {}
                TLErrorState(reason: "The server did not answer in time. Check your connection and try again.") {}
                    .padding(.horizontal, Theme.spacing3)
            }
        }
    }
}
#endif
