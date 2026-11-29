import XCTest
@testable import TallylineCore

final class PairingCodeTests: XCTestCase {
    func testPlainCodePassesThrough() {
        XCTAssertEqual(PairingCode.normalize("tlpair_abc123"), "tlpair_abc123")
    }

    func testPairURLExtractsCode() {
        XCTAssertEqual(
            PairingCode.normalize("tallyline://pair?s=https%3A%2F%2Fapi.example.com&c=tlpair_xyz"),
            "tlpair_xyz"
        )
    }

    func testSuggestedServer() {
        XCTAssertEqual(
            PairingCode.suggestedServer("tallyline://pair?s=https%3A%2F%2Fapi.example.com&c=tlpair_xyz"),
            URL(string: "https://api.example.com")
        )
        XCTAssertNil(PairingCode.suggestedServer("tlpair_abc"))
    }

    /// The API mints `?server=…&code=…`; an unread shape meant the scanner
    /// posted the whole URL as the code.
    func testAPIPairingURLShape() {
        let minted = "tallyline://pair?server=https%3A%2F%2Fapi.tallyline.app&code=tlpair_xyz"
        XCTAssertEqual(PairingCode.normalize(minted), "tlpair_xyz")
        XCTAssertEqual(PairingCode.suggestedServer(minted), URL(string: "https://api.tallyline.app"))
    }

    func testEmptyQueryValueFallsBack() {
        XCTAssertNil(PairingCode.suggestedServer("tallyline://pair?s=&c=tlpair_xyz"))
    }

    func testQuerySkipsEmptyDuplicateItems() {
        XCTAssertEqual(
            PairingCode.normalize("tallyline://pair?code=&code=tlpair_xyz"),
            "tlpair_xyz"
        )
        XCTAssertEqual(
            PairingCode.suggestedServer("tallyline://pair?server=&server=https%3A%2F%2Fapi.example.com"),
            URL(string: "https://api.example.com")
        )
    }
}

final class APIClientURLTests: XCTestCase {
    func testPathJoinsOntoBase() {
        let client = APIClient(baseURL: URL(string: "https://api.tallyline.app")!)
        XCTAssertEqual(
            client.url(for: "/v1/whoami").absoluteString,
            "https://api.tallyline.app/v1/whoami"
        )
    }

    func testSubpathBaseIsPreserved() {
        let client = APIClient(baseURL: URL(string: "https://box.example.com/tally")!)
        XCTAssertEqual(
            client.url(for: "/v1/whoami").absoluteString,
            "https://box.example.com/tally/v1/whoami"
        )
    }

    func testQueryItems() {
        let client = APIClient(baseURL: URL(string: "https://api.tallyline.app")!)
        let url = client.url(for: "/v1/issues", query: ["updatedSince": "2026-10-01T00:00:00Z"])
        XCTAssertTrue(url.absoluteString.contains("updatedSince=2026-10-01T00:00:00Z"))
    }
}

final class CredentialTests: XCTestCase {
    func testNeedsRotationWindow() {
        let soon = DeviceCredential(
            token: "tly_pat_x", expiresAt: Date().addingTimeInterval(3600),
            deviceId: "d", userId: "u", workspaceSlug: "ws", workspaceName: "W",
            serverURL: URL(string: "https://api.tallyline.app")!
        )
        XCTAssertTrue(soon.needsRotation())
        XCTAssertFalse(soon.needsRotation(within: 60))
    }

    func testInMemoryStoreRoundTrip() throws {
        let store = InMemoryCredentialStore()
        XCTAssertNil(try store.load())
        let cred = DeviceCredential(
            token: "tly_pat_x", expiresAt: Date(), deviceId: "d", userId: "u",
            workspaceSlug: "ws", workspaceName: "W",
            serverURL: URL(string: "https://api.tallyline.app")!
        )
        try store.save(cred)
        XCTAssertEqual(try store.load()?.token, "tly_pat_x")
        try store.clear()
        XCTAssertNil(try store.load())
    }
}

final class ModelDecodingTests: XCTestCase {
    func testRedeemResponseDecodes() throws {
        let json = """
        {"token":"tly_pat_abc","expiresAt":"2027-01-01T00:00:00Z","scopes":["read","write"],
         "deviceId":"d1","userId":"u1","workspace":{"slug":"acme","name":"Acme"}}
        """.data(using: .utf8)!
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        let r = try decoder.decode(PairingRedeemResponse.self, from: json)
        XCTAssertEqual(r.token, "tly_pat_abc")
        XCTAssertEqual(r.workspace.slug, "acme")
    }

    func testErrorEnvelopeDecodes() throws {
        let json = #"{"error":{"code":"BAD_CODE","message":"nope"}}"#.data(using: .utf8)!
        let e = try JSONDecoder().decode(APIErrorEnvelope.self, from: json)
        XCTAssertEqual(e.error.code, "BAD_CODE")
    }
}

final class TrackerModelTests: XCTestCase {
    func testIssueDecodes() throws {
        let json = """
        {"id":"i1","key":"ENG-42","number":42,"title":"Fix the thing","description":null,
         "state":"in_review","priority":"high","estimate":null,"dueDate":null,
         "assigneeType":"agent","assigneeId":"a1","delegateType":"agent","delegateId":"a1",
         "creatorType":"human","creatorId":"u1","projectId":null,"cycleId":null,"parentId":null,
         "source":"intake","occurrenceCount":3,"createdAt":"2026-10-01T00:00:00Z","updatedAt":"2026-10-02T00:00:00Z"}
        """.data(using: .utf8)!
        let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601
        let i = try d.decode(Issue.self, from: json)
        XCTAssertEqual(i.state, .inReview)
        XCTAssertEqual(i.priority, .high)
        XCTAssertEqual(i.occurrenceCount, 3)
    }

    func testIssuePatchEncodesOnlySetFields() throws {
        let patch = IssuePatch(state: .done)
        let data = try JSONEncoder().encode(patch)
        let obj = try JSONSerialization.jsonObject(with: data) as! [String: Any]
        XCTAssertEqual(obj["state"] as? String, "done")
        XCTAssertNil(obj["title"])
    }
}

final class StorageRootTests: XCTestCase {
    func testRedirectMovesEveryStoreAndRestores() throws {
        let redirected = FileManager.default.temporaryDirectory.appendingPathComponent("storage-root-\(UUID().uuidString)", isDirectory: true)
        defer { StorageRoot.redirect(to: nil); try? FileManager.default.removeItem(at: redirected) }
        let normal = StorageRoot.folder()
        StorageRoot.redirect(to: redirected)
        XCTAssertEqual(StorageRoot.folder(), redirected.appendingPathComponent("Tallyline", isDirectory: true))
        let store = JSONFileStore<[String]>.standard(named: "probe")
        try store.write(["x"])
        XCTAssertTrue(FileManager.default.fileExists(atPath: redirected.appendingPathComponent("Tallyline/probe.json").path))
        XCTAssertFalse(FileManager.default.fileExists(atPath: normal.appendingPathComponent("probe.json").path))
        StorageRoot.redirect(to: nil)
        XCTAssertEqual(StorageRoot.folder(), normal)
        let group = redirected.appendingPathComponent("group", isDirectory: true)
        XCTAssertEqual(StorageRoot.folder(in: group), group.appendingPathComponent("Tallyline", isDirectory: true))
    }
}
