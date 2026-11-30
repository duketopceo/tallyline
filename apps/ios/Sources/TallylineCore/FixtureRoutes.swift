import Foundation

/// Maps an API request to the bundled fixture that answers it in fixture mode
/// (the debug launch argument `-TallylineFixtureMode`). Pure, so the routing is
/// tested on Linux; the app target turns a resolution into an HTTP response.
public enum FixtureRoutes {
    public enum Resolution: Equatable, Sendable {
        /// Serve `Fixtures/<name>.json`.
        case file(String)
        /// A list route with no fixture: an empty list under this key.
        case emptyList(key: String)
        /// The server answers 500: the error state.
        case serverError
        /// The network is down: the request fails before any response (the offline state).
        case unreachable
        /// A write: fixture mode is read-only.
        case readOnly
        /// A GET with neither a fixture nor an empty form.
        case missing
    }

    /// Which Follow data fixture mode serves (`-TallylineFixtureFollow <name>`).
    public enum FollowVariant: String, Sendable, CaseIterable {
        /// The contract fixtures: one pinned run, one live run, one PR.
        case standard
        /// Every state on one screen: pinned, live, stuck, recent, outside a plan, units in every state.
        case busy
        /// No plans, runs, PRs, milestones or versions.
        case empty
        /// The server fails every Follow read.
        case error
        /// The first read of each Follow route is served; later reads find no network.
        case offline
        /// The first read of each Follow route is served; later reads get a server error (the stale banner).
        case stale
    }

    /// `path` is the request path (`/v1/...`) without the query. `priorRequests`
    /// is how many times this exact path was asked before, for `.offline`.
    public static func resolve(
        method: String,
        path: String,
        hasUpdatedSince: Bool = false,
        follow: FollowVariant = .standard,
        priorRequests: Int = 0
    ) -> Resolution {
        guard method.uppercased() == "GET" else { return .readOnly }
        let parts = path.split(separator: "/").map(String.init)
        guard parts.first == "v1" else { return .missing }
        if parts == ["v1", "whoami"] { return .file("whoami") }
        guard parts.count >= 4, parts[1] == "workspaces" else { return .missing }
        let rest = Array(parts.dropFirst(3))
        switch rest {
        case ["issues"]: return .file(hasUpdatedSince ? "issues_delta" : "issues_list")
        case ["projects"]: return .file("projects")
        case ["roadmap", "summary"]: return .file("roadmap_summary")
        case ["milestones"]: return .file("milestones")
        case ["cycles"]: return .file("cycles")
        case ["labels"]: return .file("labels")
        case ["teams"]: return .file("teams")
        case ["members"]: return .file("members")
        case ["review-queue"]: return .file("review_queue")
        case ["portfolio"]: return .file("portfolio")
        case ["agents"]: return .emptyList(key: "agents")
        default: break
        }
        if rest.count == 2, rest[0] == "issues" { return .file("issue_detail") }
        if rest.count == 3, rest[0] == "issues", rest[2] == "comments" { return .file("comments_list") }
        if rest.count >= 3, rest[0] == "projects", rest[2] == "follow" {
            let part = rest.count == 3 ? "core" : (rest.count == 4 ? rest[3] : "")
            guard ["core", "ci", "versions"].contains(part) else { return .missing }
            return followResolution(part: part, variant: follow, priorRequests: priorRequests)
        }
        return .missing
    }

    private static func followResolution(part: String, variant: FollowVariant, priorRequests: Int) -> Resolution {
        switch variant {
        case .standard: return .file("follow_\(part)")
        case .busy: return .file(part == "versions" ? "follow_versions" : "follow_\(part)_busy")
        case .empty: return .file("follow_\(part)_empty")
        case .error: return .serverError
        case .offline: return priorRequests == 0 ? followResolution(part: part, variant: .busy, priorRequests: 0) : .unreachable
        case .stale: return priorRequests == 0 ? followResolution(part: part, variant: .busy, priorRequests: 0) : .serverError
        }
    }

    /// The error body fixture mode answers with when it has nothing to serve.
    public static func errorBody(_ resolution: Resolution, method: String, path: String) -> (status: Int, body: Data) {
        let message: String
        let code: String
        let status: Int
        switch resolution {
        case .readOnly:
            status = 403; code = "FIXTURE_READ_ONLY"; message = "Fixture mode is read-only."
        case .serverError:
            status = 500; code = "FIXTURE_SERVER_ERROR"; message = "The server could not read this project."
        default:
            status = 404; code = "FIXTURE_MISSING"; message = "No fixture for \(method) \(path)."
        }
        let envelope = APIErrorEnvelope(error: .init(code: code, message: message))
        let data = (try? JSONEncoder().encode(envelope)) ?? Data()
        return (status, data)
    }
}
