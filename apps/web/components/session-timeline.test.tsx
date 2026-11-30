import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { followHref, SessionTimeline, type Session } from "./session-timeline";

const session = (over: Partial<Session> = {}): Session => ({
  id: "disp_1",
  status: "completed",
  trigger: "assign",
  agentId: "a1",
  agentName: "Builder",
  createdAt: "2026-11-29T10:00:00.000Z",
  session: { id: "run_42", status: "completed", pullRequests: [] },
  events: [],
  ...over,
});

const render = (projectId: string | null | undefined, sessions: Session[]) =>
  renderToStaticMarkup(
    <SessionTimeline issueKey="ENG-1" projectId={projectId} initial={sessions} outcomes={{}} onRerun={() => undefined} onReassign={() => undefined} />,
  );

describe("followHref", () => {
  it("builds a run deep link with the agent session id", () => {
    expect(followHref("proj_1", session())).toBe("/projects/proj_1?sel=run%3Arun_42");
  });

  it("returns null without a project", () => {
    expect(followHref(null, session())).toBeNull();
    expect(followHref(undefined, session())).toBeNull();
  });

  it("returns null when the dispatch never opened an agent session", () => {
    expect(followHref("proj_1", session({ session: null }))).toBeNull();
  });
});

describe("SessionTimeline Open in Follow link", () => {
  it("links each session with an agent session to its Follow run", () => {
    const html = render("proj_1", [session()]);
    expect(html).toContain("Open in Follow");
    expect(html).toContain('href="/projects/proj_1?sel=run%3Arun_42"');
  });

  it("omits the link when the issue has no project", () => {
    expect(render(null, [session()])).not.toContain("Open in Follow");
  });

  it("shows an explicit empty state when there are no sessions", () => {
    const html = render("proj_1", []);
    expect(html).toContain("No agent has worked on this issue yet");
    expect(html).not.toContain("Open in Follow");
  });
});
