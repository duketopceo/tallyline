"use client";

import { Button, buttonClass, EmptyState, Section } from "@tallyline/silver-lining/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SessionBadge } from "@/components/app/session-badge";
import { Glint } from "@/components/app/ui";
import { relTime } from "@/lib/format";
import { selQuery } from "@/lib/follow";

export interface SessionEvent { id: number; kind: string; message: string; createdAt: string }
export interface Session {
  id: string;
  status: string;
  trigger: string;
  agentId: string;
  agentName: string;
  createdAt: string;
  /** U25: the agent session opened for this run, with the PRs the agent reported */
  session?: { id: string; status: string; pullRequests: string[] } | null;
  events: SessionEvent[];
}

const prLabel = (url: string) => {
  const m = /\/([^/]+)\/pull\/(\d+)/.exec(url);
  return m ? `${m[1]}#${m[2]}` : "Pull request";
};
export interface Outcome { branch?: string; pr?: string; reason?: string }

const KIND: Record<string, string> = { reading: "Reading", planning: "Planning", implementing: "Implementing", testing: "Testing", pr: "Pull request", error: "Error", note: "Note" };
/** Follow deep link to the run behind a timeline row; null without a project or an opened agent session. */
export function followHref(projectId: string | null | undefined, s: Pick<Session, "session">): string | null {
  if (!projectId || !s.session) return null;
  return `/projects/${encodeURIComponent(projectId)}${selQuery({ kind: "run", id: s.session.id })}`;
}

const TRIGGER: Record<string, string> = { assign: "assigned", mention: "mentioned" };

// Agent sessions: provenance first (which agent, how it was started, what it
// reported), live line while running, full log on demand. Repeats collapse.
export function SessionTimeline({
  issueKey, projectId, initial, outcomes, onRerun, onReassign,
}: {
  issueKey: string;
  projectId?: string | null | undefined;
  initial: Session[];
  outcomes: Record<string, Outcome>;
  onRerun: (s: Session) => void;
  onReassign: (anchor: HTMLElement) => void;
}) {
  const [sessions, setSessions] = useState<Session[]>(initial);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/issues/${issueKey}/sessions`, { cache: "no-store" });
      if (res.ok) setSessions(((await res.json()) as { sessions?: Session[] }).sessions ?? []);
    } catch {
      // keep current sessions; the stream drives the next refresh
    }
  }, [issueKey]);

  useEffect(() => setSessions(initial), [initial]);

  // session logs update in place; the section never steals focus or scroll
  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const es = new EventSource("/api/events/stream");
    let pending = false;
    es.onmessage = (msg) => {
      try {
        const e = JSON.parse(msg.data as string) as { issueKey?: string; action?: string };
        if (e.issueKey === issueKey && !pending && (e.action === "session_update" || e.action?.startsWith("dispatch"))) {
          pending = true;
          setTimeout(() => { pending = false; void refresh(); }, 250);
        }
      } catch { /* malformed frame */ }
    };
    return () => es.close();
  }, [issueKey, refresh]);

  // collapse consecutive identical sessions (same agent, trigger, status)
  const rows = useMemo(() => {
    const out: { s: Session; count: number }[] = [];
    for (const s of sessions) {
      const prev = out.at(-1);
      if (prev && prev.s.agentId === s.agentId && prev.s.trigger === s.trigger && prev.s.status === s.status && s.events.length === 0 && prev.s.events.length === 0) prev.count++;
      else out.push({ s, count: 1 });
    }
    return out;
  }, [sessions]);

  return (
    <Section id="sessions" title="Agent sessions" {...(rows.length === 0 ? {} : { count: sessions.length })} className="mt-8">
      {rows.length === 0 ? (
        <EmptyState compact title="No agent sessions" reason="No agent has worked on this issue yet. Assign one, or mention it in a comment." />
      ) : (
      <ul className="mt-2">
        {rows.map(({ s, count }) => {
          const failed = s.status === "dispatch_failed";
          const last = s.events.at(-1);
          const out = outcomes[s.id];
          const expanded = open[s.id];
          const follow = followHref(projectId, s);
          // PRs the agent reported on its session, plus the one in the completion event
          const prs = [...new Set([...(s.session?.pullRequests ?? []), ...(out?.pr ? [out.pr] : [])])].filter((u) => /^https:\/\//.test(u));
          return (
            <li key={s.id} id={`session-${s.id}`} className={`border-b py-3 ${failed ? "border-lining-bright" : "border-lining-faint"}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <Glint size={12} label="" />
                <span className="text-body font-medium text-ink">{s.agentName}</span>
                <SessionBadge status={s.status} />
                <span className="text-ink-subtle">{TRIGGER[s.trigger] ?? s.trigger}{count > 1 ? ` · ${count} attempts` : ""}</span>
                <time className="ml-auto tabular-nums text-ink-subtle" dateTime={s.createdAt} title={new Date(s.createdAt).toLocaleString()} suppressHydrationWarning>{relTime(s.createdAt)} ago</time>
              </div>
              {s.status === "claimed" && last && <p className="mt-2 truncate font-mono text-xs text-ink-muted" aria-live="polite">{last.message}</p>}
              {(prs.length > 0 || out?.branch || follow) && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-ink-muted">
                  {out?.branch && <span className="font-mono">{out.branch}</span>}
                  {prs.map((url) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="rounded-xs font-mono text-accent hover:text-accent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent" aria-label={`Open pull request ${prLabel(url)}`}>{prLabel(url)}</a>
                  ))}
                  {follow && <Link href={follow} className={buttonClass({ variant: "ghost", size: "sm" })}>Open in Follow</Link>}
                </p>
              )}
              {failed && (
                <div className="mt-2 flex flex-wrap items-center gap-2" role="alert">
                  <span className="text-body text-urgent">{s.agentName} did not finish{out?.reason ? `: ${out.reason}` : ""}.</span>
                  <Button size="sm" variant="primary" onClick={() => onRerun(s)}>Re-run {s.agentName}</Button>
                  <Button size="sm" onClick={(e) => onReassign(e.currentTarget)}>Reassign</Button>
                </div>
              )}
              {s.events.length > 0 && (
                <>
                  <Button size="sm" variant="ghost" aria-expanded={!!expanded} onClick={() => setOpen((o) => ({ ...o, [s.id]: !o[s.id] }))} className="mt-2">
                    {expanded ? "Hide log" : `Show log (${s.events.length} ${s.events.length === 1 ? "entry" : "entries"})`}
                  </Button>
                  {expanded && (
                    <ol className="mt-1 space-y-1 border-l border-lining-faint pl-3">
                      {s.events.map((e) => (
                        <li key={e.id} className="flex items-baseline gap-2 font-mono text-xs">
                          <time className="w-[60px] shrink-0 tabular-nums text-ink-subtle" dateTime={e.createdAt} suppressHydrationWarning>{new Date(e.createdAt).toLocaleTimeString("en-US", { hour12: false })}</time>
                          <span className={`w-[92px] shrink-0 ${e.kind === "error" ? "text-urgent" : e.kind === "pr" ? "text-accent" : "text-ink-subtle"}`}>{KIND[e.kind] ?? e.kind}</span>
                          <span className="min-w-0 break-words text-ink-muted">{e.message}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      )}
    </Section>
  );
}
