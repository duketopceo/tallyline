import Foundation

public enum NowFeed {
    /// Data older than this is marked "as of" (Following, the pulse).
    public static let staleAfter: TimeInterval = 300

    /// One sentence for a finished merge or a move to done. Shared with Home.
    public static func sentence(for merge: RoadmapSummary.Merge) -> String {
        let who = merge.actorName ?? (merge.actorType == "agent" ? "An agent" : "Someone")
        if let pr = merge.pr {
            return "\(who) merged #\(pr.number) for \(merge.issueKey)"
        }
        return "\(who) finished \(merge.issueKey)"
    }
}

/// The one-line agent pulse at the foot of the shell.
public struct PulseSummary: Equatable, Sendable {
    public var agentsWorking: Int
    public var inReview: Int
    public var waitingToSend: Int
    public var online: Bool
    public var asOf: Date?

    public init(agentsWorking: Int, inReview: Int, waitingToSend: Int, online: Bool, asOf: Date? = nil) {
        self.agentsWorking = agentsWorking; self.inReview = inReview
        self.waitingToSend = waitingToSend; self.online = online; self.asOf = asOf
    }

    /// Agents on issues that are in progress, counted once each.
    public static func agentsWorking(in issues: [Issue]) -> Int {
        Set(issues.compactMap { issue -> String? in
            guard issue.state == .inProgress else { return nil }
            if issue.assigneeType == "agent", let id = issue.assigneeId { return id }
            if issue.delegateType == "agent", let id = issue.delegateId { return id }
            return nil
        }).count
    }

    /// "2 agents working · 3 in review · 1 waiting to send", only the
    /// non-zero parts; "Up to date" when there are none; "Offline ·" leads when
    /// there is no network.
    public var text: String {
        var parts: [String] = []
        if agentsWorking > 0 { parts.append("\(agentsWorking) agent\(agentsWorking == 1 ? "" : "s") working") }
        if inReview > 0 { parts.append("\(inReview) in review") }
        if waitingToSend > 0 { parts.append("\(waitingToSend) waiting to send") }
        let body = parts.isEmpty ? "Up to date" : parts.joined(separator: " · ")
        return online ? body : "Offline · \(body)"
    }

    public var isIdle: Bool { agentsWorking == 0 }

    /// Where a tap goes: Review when something waits there, else the Outbox.
    public var tapTarget: Target { inReview > 0 ? .review : .outbox }

    public enum Target: Sendable { case review, outbox }
}
