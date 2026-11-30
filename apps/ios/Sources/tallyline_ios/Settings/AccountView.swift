#if os(iOS)
import SwiftUI
import UIKit
import TallylineCore
import TallylineDesign

struct AccountView: View {
    var session: SessionModel
    let credential: DeviceCredential
    @State private var renewing = false
    @State private var renewMessage: String?
    @State private var renewed = 0

    var body: some View {
        SettingsPage {
            SettingsGroup {
                TLRow { ValueRow("Name", value: session.me?.name ?? "Unknown") }
                TLRow { ValueRow("Workspace", value: credential.workspaceName) }
                TLRow { ValueRow("Server", value: credential.serverURL.host ?? credential.serverURL.absoluteString) }
            }
            SettingsGroup(
                header: "This phone's access",
                footer: renewMessage ?? "Access renews itself before it expires. Renew now if you want a fresh one."
            ) {
                TLRow {
                    ValueRow("Expires") {
                        Text(credential.expiresAt.formatted(.relative(presentation: .named)))
                    }
                }
                SettingsAction(title: renewing ? "Renewing" : "Renew now", isEnabled: !renewing) {
                    Task {
                        renewing = true
                        let ok = await session.rotateNow()
                        renewing = false
                        renewMessage = ok ? "Renewed." : "Could not renew. Check your connection."
                        if ok { renewed += 1 }
                    }
                }
            }
            SettingsGroup(
                header: "Paired devices",
                footer: "Manage every paired device from Settings > Devices on the web."
            ) {
                TLRow { ValueRow("This device", value: UIDevice.current.name) }
            }
        }
        .navigationTitle("Account")
        .navigationBarTitleDisplayMode(.inline)
        .sensoryFeedback(.success, trigger: renewed)
    }
}
#endif
