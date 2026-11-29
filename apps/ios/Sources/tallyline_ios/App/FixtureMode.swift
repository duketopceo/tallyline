#if os(iOS) && DEBUG
import Foundation
import TallylineCore

/// Debug-only fixture mode for UI tests: `-TallylineFixtureMode` signs in a
/// stub session and answers every API call from bundled JSON, so no server is
/// needed. Compiled out of Release builds.
///
/// `-TallylineFixtureScreen kit-gallery` opens the kit gallery instead of the
/// signed-in shell.
enum FixtureMode {
    static let argument = "-TallylineFixtureMode"
    static let screenArgument = "-TallylineFixtureScreen"

    enum Screen: String {
        case app
        case kitGallery = "kit-gallery"
    }

    static let isActive = ProcessInfo.processInfo.arguments.contains(argument)

    /// The start screen; `.app` unless fixture mode is on and names another.
    static let screen: Screen = {
        let args = ProcessInfo.processInfo.arguments
        guard isActive, let index = args.firstIndex(of: screenArgument), args.indices.contains(index + 1) else { return .app }
        return Screen(rawValue: args[index + 1]) ?? .app
    }()

    private static let credential = DeviceCredential(
        token: "tly_pat_fixture",
        expiresAt: Date(timeIntervalSinceNow: 365 * 86_400),
        deviceId: "fixture-device",
        userId: "fixture-user",
        workspaceSlug: "fixture",
        workspaceName: "Fixture workspace",
        serverURL: URL(string: "https://fixture.invalid")!
    )

    /// A signed-in session whose HTTP goes to `FixtureURLProtocol`. Local state
    /// from earlier launches is cleared first so every launch starts the same.
    @MainActor
    static func makeSession() -> SessionModel {
        resetLocalState()
        let store = InMemoryCredentialStore()
        try? store.save(credential)
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [FixtureURLProtocol.self]
        return SessionModel(
            store: store,
            shelf: CredentialShelf { _ in InMemoryCredentialStore() },
            urlSession: URLSession(configuration: configuration)
        )
    }

    private static func resetLocalState() {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return }
        try? FileManager.default.removeItem(at: base.appendingPathComponent("Tallyline", isDirectory: true))
    }
}

/// Serves `Fixtures/<name>.json` from the app bundle (copied there by the
/// Debug-only build phase in project.yml) for every request the app makes.
final class FixtureURLProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url, let client else { return }
        let method = request.httpMethod ?? "GET"
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let resolution = FixtureRoutes.resolve(method: method, path: url.path, hasUpdatedSince: query.contains { $0.name == "updatedSince" })
        let (status, body) = Self.respond(to: resolution, method: method, path: url.path)
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"]) else {
            client.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        client.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client.urlProtocol(self, didLoad: body)
        client.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}

    private static func respond(to resolution: FixtureRoutes.Resolution, method: String, path: String) -> (Int, Data) {
        switch resolution {
        case let .file(name):
            guard let url = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"),
                  let data = try? Data(contentsOf: url)
            else {
                return FixtureRoutes.errorBody(.missing, method: method, path: path)
            }
            return (200, data)
        case let .emptyList(key):
            return (200, Data("{\"\(key)\":[]}".utf8))
        case .readOnly, .missing:
            return FixtureRoutes.errorBody(resolution, method: method, path: path)
        }
    }
}
#endif
