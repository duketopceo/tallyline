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
        /// A write: fixture mode is read-only.
        case readOnly
        /// A GET with neither a fixture nor an empty form.
        case missing
    }

    /// `path` is the request path (`/v1/...`) without the query.
    public static func resolve(method: String, path: String, hasUpdatedSince: Bool = false) -> Resolution {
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
        case ["agents"]: return .emptyList(key: "agents")
        default: break
        }
        if rest.count == 2, rest[0] == "issues" { return .file("issue_detail") }
        if rest.count == 3, rest[0] == "issues", rest[2] == "comments" { return .file("comments_list") }
        if rest.count == 3, rest[0] == "projects", rest[2] == "follow" { return .file("follow_core") }
        if rest.count == 4, rest[0] == "projects", rest[2] == "follow", rest[3] == "ci" { return .file("follow_ci") }
        if rest.count == 4, rest[0] == "projects", rest[2] == "follow", rest[3] == "versions" { return .file("follow_versions") }
        return .missing
    }

    /// The error body fixture mode answers with when it has nothing to serve.
    public static func errorBody(_ resolution: Resolution, method: String, path: String) -> (status: Int, body: Data) {
        let message: String
        let code: String
        let status: Int
        switch resolution {
        case .readOnly:
            status = 403; code = "FIXTURE_READ_ONLY"; message = "Fixture mode is read-only."
        default:
            status = 404; code = "FIXTURE_MISSING"; message = "No fixture for \(method) \(path)."
        }
        let body: [String: Any] = ["error": ["code": code, "message": message]]
        let data = (try? JSONSerialization.data(withJSONObject: body)) ?? Data()
        return (status, data)
    }
}
