#if os(iOS) && DEBUG
import Foundation
import OSLog
import TallylineCore

/// Debug-only fixture mode for UI tests: `-TallylineFixtureMode` signs in a
/// stub session and answers every API call from bundled JSON, so no server is
/// needed. Compiled out of Release builds.
///
/// `-TallylineFixtureScreen kit-gallery` opens the kit gallery instead of the
/// signed-in shell; `-TallylineFixtureScreen signed-out` starts with no session,
/// on the sign-in screen.
enum FixtureMode {
    static let argument = "-TallylineFixtureMode"
    static let screenArgument = "-TallylineFixtureScreen"
    static let followArgument = "-TallylineFixtureFollow"

    enum Screen: String {
        case app
        case kitGallery = "kit-gallery"
        case signedOut = "signed-out"
    }

    static let isActive = ProcessInfo.processInfo.arguments.contains(argument)

    /// "Now" for the Follow screen in fixture mode: a minute after the Follow
    /// fixtures were generated, so ages and "recent" windows do not drift with the clock.
    static let referenceDate = Date(timeIntervalSince1970: 1_795_972_860)

    /// Which Follow data to serve: `-TallylineFixtureFollow busy|empty|error|offline|stale`.
    static let followVariant: FixtureRoutes.FollowVariant = {
        let args = ProcessInfo.processInfo.arguments
        guard isActive, let index = args.firstIndex(of: followArgument), args.indices.contains(index + 1) else { return .standard }
        return FixtureRoutes.FollowVariant(rawValue: args[index + 1]) ?? .standard
    }()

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

    /// A signed-in session whose HTTP goes to `FixtureURLProtocol`. Storage is
    /// redirected to a fresh fixture-only folder first.
    @MainActor
    static func makeSession() -> SessionModel {
        useFreshStorage()
        let store = InMemoryCredentialStore()
        if screen != .signedOut { try? store.save(credential) }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [FixtureURLProtocol.self]
        return SessionModel(
            store: store,
            shelf: CredentialShelf { _ in InMemoryCredentialStore() },
            urlSession: URLSession(configuration: configuration)
        )
    }

    /// Fixture data lives in its own temporary folder, never in the real
    /// Application Support store, so a Debug run with the fixture argument cannot
    /// delete a developer's pending writes. It starts empty on every launch.
    private static func useFreshStorage() {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("tallyline-fixture-mode", isDirectory: true)
        try? FileManager.default.removeItem(at: root)
        StorageRoot.redirect(to: root)
    }
}

/// Serves `Fixtures/<name>.json` from the app bundle (copied there by the
/// Debug-only build phase in project.yml) for every request the app makes.
final class FixtureURLProtocol: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    /// How often each path was asked, for the offline Follow variant.
    private static let served = OSAllocatedUnfairLock(initialState: [String: Int]())

    override func startLoading() {
        guard let url = request.url, let client else { return }
        let method = request.httpMethod ?? "GET"
        let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let prior = Self.served.withLock { counts -> Int in
            let before = counts[url.path, default: 0]
            counts[url.path] = before + 1
            return before
        }
        let resolution = FixtureRoutes.resolve(
            method: method, path: url.path, hasUpdatedSince: query.contains { $0.name == "updatedSince" },
            follow: FixtureMode.followVariant, priorRequests: prior
        )
        if resolution == .unreachable {
            client.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            return
        }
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
        case .readOnly, .missing, .serverError, .unreachable:
            return FixtureRoutes.errorBody(resolution, method: method, path: path)
        }
    }
}
#endif
