#if os(iOS)
@preconcurrency import AVFoundation
import AuthenticationServices
import CryptoKit
import SwiftUI
import TallylineCore
import TallylineDesign
import UIKit

/// Cloud: Sign in with Apple → api.tallyline.app. Self-host: pair with a code.
struct InstancePickerView: View {
    var session: SessionModel
    @State private var serverText = TallylineConfig.defaultServerURL.absoluteString
    @State private var showSelfHost = false
    @State private var appleBusy = false
    @State private var rawNonce = ""

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: Theme.spacing6) {
                    VStack(spacing: Theme.spacing2) {
                        Text("tallyline")
                            .font(.tl(.display))
                        Text("Sign in to a workspace")
                            .font(.tl(.body))
                            .foregroundStyle(Theme.inkMuted)
                    }

                    SignInWithAppleButton(.signIn) { request in
                        let nonce = Self.randomNonce()
                        rawNonce = nonce
                        request.requestedScopes = [.fullName, .email]
                        request.nonce = Self.sha256(nonce)
                    } onCompletion: { result in
                        Task { await handleApple(result) }
                    }
                    .signInWithAppleButtonStyle(.black)
                    // Accessibility audit: hit area ≥ 44×44; prefer a tall control
                    // so default Dynamic Type still clears the gate.
                    .frame(maxWidth: .infinity, minHeight: 48)
                    .padding(.horizontal, Theme.spacing6)
                    .disabled(appleBusy)

                    if let error = session.lastError {
                        Text(error)
                            .font(.tl(.body))
                            .foregroundStyle(Theme.urgent)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, Theme.spacing4)
                    }

                    Button {
                        showSelfHost.toggle()
                    } label: {
                        Text(showSelfHost ? "Hide self-hosted options" : "Self-hosted or pairing code")
                            .frame(maxWidth: .infinity)
                    }
                    .tlButtonStyle(.ghost)
                    .padding(.horizontal, Theme.spacing6)

                    if showSelfHost {
                        TLField("Server", text: $serverText, prompt: "https://api.tallyline.app")
                            .keyboardType(.URL)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .padding(.horizontal, Theme.spacing4)
                        NavigationLink(value: "pair") {
                            Text("Continue with pairing")
                                .frame(maxWidth: .infinity)
                        }
                        .tlButtonStyle(.primary)
                        .padding(.horizontal, Theme.spacing4)
                        .disabled(URL(string: normalizedServer) == nil)
                    }
                }
                .padding(.vertical, Theme.spacing8)
                .frame(maxWidth: .infinity)
            }
            .navigationDestination(for: String.self) { _ in
                PairView(session: session, serverURL: URL(string: normalizedServer)!)
            }
        }
    }

    private var normalizedServer: String {
        var s = serverText.trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty && !s.contains("://") { s = "https://" + s }
        return s
    }

    private func handleApple(_ result: Result<ASAuthorization, Error>) async {
        appleBusy = true
        defer { appleBusy = false }
        switch result {
        case .failure(let error):
            if let asErr = error as? ASAuthorizationError, asErr.code == .canceled {
                session.clearError()
                return
            }
            session.setError(error.localizedDescription)
        case .success(let auth):
            guard let cred = auth.credential as? ASAuthorizationAppleIDCredential,
                  let tokenData = cred.identityToken,
                  let identityToken = String(data: tokenData, encoding: .utf8) else {
                session.setError("Apple did not return an identity token")
                return
            }
            do {
                try await session.signInWithApple(
                    identityToken: identityToken,
                    rawNonce: rawNonce,
                    deviceName: UIDevice.current.name,
                    serverURL: TallylineConfig.defaultServerURL
                )
            } catch {
                // SessionModel already sets lastError; keep a fallback message.
                if session.lastError == nil {
                    session.setError(error.localizedDescription)
                }
            }
        }
    }

    private static func randomNonce(length: Int = 32) -> String {
        var bytes = [UInt8](repeating: 0, count: length)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "SecRandomCopyBytes failed")
        return Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    private static func sha256(_ input: String) -> String {
        let digest = SHA256.hash(data: Data(input.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }
}

/// Paste or scan a `tlpair_…` code from Settings → Devices in the web app.
struct PairView: View {
    var session: SessionModel
    let serverURL: URL
    @State private var code = ""
    @State private var busy = false
    @State private var showScanner = false

    var body: some View {
        VStack(spacing: Theme.spacing6) {
            Spacer()
            Text("Pair this device")
                .font(.tl(.headline))
            Text("In the web app, open Settings → Devices and create a pairing code.")
                .font(.tl(.body))
                .foregroundStyle(Theme.inkMuted)
                .multilineTextAlignment(.center)
                .padding(.horizontal, Theme.spacing4)
            VStack(spacing: Theme.spacing3) {
                TLField("Pairing code", text: $code, prompt: "tlpair_…")
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                TLButton("Scan QR code", variant: .secondary) { showScanner = true }
                    .frame(maxWidth: .infinity)
                TLButton("Pair device", loadingTitle: "Pairing", variant: .primary, isLoading: busy) {
                    Task { await redeem() }
                }
                .frame(maxWidth: .infinity)
                .disabled(code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || busy)
            }
            .padding(.horizontal, Theme.spacing4)
            if let error = session.lastError {
                Text(error)
                    .font(.tl(.body))
                    .foregroundStyle(Theme.urgent)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, Theme.spacing4)
            }
            Spacer()
        }
        .sheet(isPresented: $showScanner) {
            QRScannerView { scanned in
                showScanner = false
                if let server = PairingCode.suggestedServer(scanned) {
                    Task {
                        try? await session.pair(code: scanned, deviceName: UIDevice.current.name, serverURL: server)
                    }
                } else {
                    code = scanned
                }
            }
        }
    }

    private func redeem() async {
        busy = true
        defer { busy = false }
        try? await session.pair(code: code, deviceName: UIDevice.current.name, serverURL: serverURL)
    }
}

/// AVFoundation QR reader wrapped for SwiftUI. Emits the first `tlpair_` or
/// `tallyline://pair` payload it sees, then closes.
struct QRScannerView: UIViewControllerRepresentable {
    let onCode: (String) -> Void

    func makeUIViewController(context: Context) -> ScannerController {
        let vc = ScannerController()
        vc.onCode = onCode
        return vc
    }

    func updateUIViewController(_ uiViewController: ScannerController, context: Context) {}

    @MainActor final class ScannerController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
        var onCode: ((String) -> Void)?
        private let captureSession = AVCaptureSession()
        private var fired = false

        override func viewDidLoad() {
            super.viewDidLoad()
            guard let device = AVCaptureDevice.default(for: .video),
                  let input = try? AVCaptureDeviceInput(device: device),
                  captureSession.canAddInput(input) else { return }
            captureSession.addInput(input)
            let output = AVCaptureMetadataOutput()
            guard captureSession.canAddOutput(output) else { return }
            captureSession.addOutput(output)
            output.setMetadataObjectsDelegate(self, queue: .main)
            output.metadataObjectTypes = [.qr]
            let preview = AVCaptureVideoPreviewLayer(session: captureSession)
            preview.videoGravity = .resizeAspectFill
            preview.frame = view.bounds
            view.layer.addSublayer(preview)
        }

        override func viewDidLayoutSubviews() {
            super.viewDidLayoutSubviews()
            view.layer.sublayers?.first?.frame = view.bounds
        }

        override func viewWillAppear(_ animated: Bool) {
            super.viewWillAppear(animated)
            DispatchQueue.global().async { self.captureSession.startRunning() }
        }

        override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            captureSession.stopRunning()
        }

        nonisolated func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
            guard let payload = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue,
                  payload.hasPrefix("tlpair_") || payload.hasPrefix("tallyline://") else { return }
            MainActor.assumeIsolated {
                guard !fired else { return }
                fired = true
                onCode?(payload)
            }
        }
    }
}
#endif
