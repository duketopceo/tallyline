"use client";

import type { IssueState, Priority } from "@tallyline/types";
import Link from "next/link";
import { Button, EmptyState, IconButton, Input, Notice } from "@tallyline/silver-lining/react";
import { useEffect, useRef, useState } from "react";
import { PRIORITY_LABEL, relTime, STATE_LABEL } from "@/lib/format";
import { useMerged } from "./issue-store";
import { useIssueEditors } from "./pickers";
import { useNames, usePeek } from "./providers";
import { SessionBadge } from "./session-badge";
import { Assignee, Glint, Kbd, PriorityGlyph, Skeleton, StateGlyph } from "./ui";
import { IconX } from "./icons";

export interface IssueDetail {
  key: string;
  title: string;
  description: string | null;
  state: IssueState;
  priority: Priority;
  assigneeType: "human" | "agent" | null;
  assigneeId: string | null;
  creatorType: string;
  creatorId: string | null;
  source: string;
  teamId: string;
  /** web permalink computed by the API from its configured web origin */
  url?: string;
  cycleId: string | null;
  projectId: string | null;
  estimate: number | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  version?: number;
  labels: { id: string; name: string; color: string }[];
}
interface SessionLite { id: string; status: string; agentName: string; createdAt: string; events: { id: number; kind: string; message: string }[] }
interface CommentLite { id: string; body: string; actorType: string; actorId: string | null; createdAt: string }

const cache = new Map<string, { issue: IssueDetail; sessions: SessionLite[]; comments: CommentLite[] }>();

export function PeekBody({ issueKey }: { issueKey: string }) {
  const peek = usePeek();
  const names = useNames();
  const editors = useIssueEditors();
  const [data, setData] = useState(cache.get(issueKey) ?? null);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [width, setWidth] = useState(480);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const w = Number(localStorage.getItem("tl:peek:width"));
      if (w >= 480 && w <= 720) setWidth(w);
    } catch {
      // unremembered width is fine
    }
  }, []);

  useEffect(() => {
    const ac = new AbortController();
    const get = async <T,>(p: string): Promise<T | null> => {
      const r = await fetch(p, { signal: ac.signal, cache: "no-store" });
      return r.ok ? ((await r.json()) as T) : null;
    };
    void (async () => {
      try {
        const [issue, sessions, comments] = await Promise.all([
          get<IssueDetail>(`/api/issues/${issueKey}`),
          get<{ sessions: SessionLite[] }>(`/api/issues/${issueKey}/sessions`),
          get<{ comments: CommentLite[] }>(`/api/issues/${issueKey}/comments`),
        ]);
        if (!issue) return setError(true);
        const next = { issue, sessions: sessions?.sessions ?? [], comments: comments?.comments ?? [] };
        cache.set(issueKey, next);
        setData(next);
        setError(false);
      } catch {
        if (!ac.signal.aborted) setError(true);
      }
    })();
    return () => ac.abort();
  }, [issueKey]);

  const issue = useMerged(data?.issue ?? ({ key: issueKey } as IssueDetail));
  const loading = !data;

  function close() {
    peek.close();
    document.querySelector<HTMLElement>('[data-cursor="true"] [data-title-link]')?.focus();
  }

  const asLike = { ...issue, assigneeType: issue.assigneeType, assigneeId: issue.assigneeId };
  const assigneeName = names.assignee(issue.assigneeType, issue.assigneeId);
  const creator = names.actor(issue.creatorType, issue.creatorId);
  const lastSession = data?.sessions[0];

  const propRow = "flex w-full items-center gap-2 text-left text-ink";
  return (
    <aside
      ref={ref}
      aria-label={`Peek ${issueKey}`}
      style={{ ["--peek-w" as string]: `${width}px` }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !editing) {
          e.stopPropagation();
          close();
        }
      }}
      className="peek-surface sl-glass-overlay fixed inset-y-0 right-0 z-40 flex w-[min(480px,100vw)] shrink-0 flex-col min-[1440px]:static min-[1440px]:z-auto min-[1440px]:w-[var(--peek-w)]"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize peek panel"
        aria-valuemin={480}
        aria-valuemax={720}
        aria-valuenow={width}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          const w = Math.min(720, Math.max(480, width + (e.key === "ArrowLeft" ? 24 : -24)));
          setWidth(w);
          try { localStorage.setItem("tl:peek:width", String(w)); } catch { /* ignore */ }
        }}
        className="absolute -left-1 top-0 hidden h-full w-2 cursor-col-resize hover:bg-accent/30 focus-visible:bg-accent/40 min-[1440px]:block"
      />
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--sl-gold-hairline)] px-5">
        <span className="rounded-xs bg-surface-2 px-1.5 py-0.5 font-mono text-micro text-ink-muted">{issueKey}</span>
        <Link href={`/issues/${issueKey}`} className="ml-auto text-xs text-accent hover:text-accent-hover">Open full <Kbd>⏎</Kbd></Link>
        <IconButton size="sm" label="Close peek" icon={<IconX size={14} aria-hidden />} onClick={close} />
      </header>
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {error && <Notice tone="error" title={`Could not load ${issueKey}`}>Check your connection, then press Space to retry.</Notice>}
        {loading && !error && (
          <div role="status" aria-busy="true" aria-label="Loading issue" className="space-y-3">
            <Skeleton className="h-6 w-3/4" /><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-24 w-full" />
          </div>
        )}
        {data && (
          <>
            {editing ? (
              <Input
                autoFocus
                defaultValue={issue.title}
                label="Issue title"
                labelHidden
                onBlur={() => setEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const v = e.currentTarget.value.trim();
                    if (v && v !== issue.title) editors.setTitle(asLike, v);
                    setEditing(false);
                  } else if (e.key === "Escape") {
                    e.stopPropagation();
                    setEditing(false);
                  }
                }}
                className="h-auto! py-1 font-display text-2xl! font-semibold"
              />
            ) : (
              <h2 className="font-display text-2xl font-semibold leading-tight tracking-tight">
                <Button variant="ghost" onClick={() => setEditing(true)} title="Edit title (e)" className="h-auto! min-h-8 w-full whitespace-normal! py-1"><span className="w-full text-left font-display text-2xl font-semibold leading-tight tracking-tight text-ink">{issue.title}</span></Button>
              </h2>
            )}
            <div className="mt-5 space-y-0.5">
              <Button variant="ghost" className="w-full" onClick={(e) => editors.pickState(e.currentTarget, [asLike])} aria-label={`State: ${STATE_LABEL[issue.state]}. Change (s)`}>
                <span className={propRow}><StateGlyph state={issue.state} labelled={false} />{STATE_LABEL[issue.state]}<Kbd glyph="s" /></span>
              </Button>
              <Button variant="ghost" className="w-full" onClick={(e) => editors.pickPriority(e.currentTarget, [asLike])} aria-label={`Priority: ${PRIORITY_LABEL[issue.priority]}. Change (p)`}>
                <span className={propRow}><PriorityGlyph priority={issue.priority} labelled={false} />{PRIORITY_LABEL[issue.priority]}<Kbd glyph="p" /></span>
              </Button>
              <Button variant="ghost" className="w-full" onClick={(e) => editors.pickAssignee(e.currentTarget, [asLike])} aria-label={`Assignee: ${assigneeName ?? "Unassigned"}${issue.assigneeType === "agent" ? " agent" : ""}. Change (a)`}>
                <span className={propRow}><span aria-hidden className="inline-flex"><Assignee type={issue.assigneeType} name={assigneeName} size={16} /></span>{assigneeName ?? "Unassigned"}{issue.assigneeType === "agent" && <span className="text-xs text-ink-subtle"> agent</span>}<Kbd glyph="a" /></span>
              </Button>
            </div>
            {issue.labels.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Labels">
                {issue.labels.map((l) => (
                  <li key={l.id} className="flex items-center gap-1.5 rounded-full border border-lining px-2 py-0.5 text-xs text-ink-muted">
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name}
                  </li>
                ))}
              </ul>
            )}
            {issue.creatorType === "agent" && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-muted">
                <Glint size={12} label={`Filed by agent ${creator}`} />Filed by {creator} via {issue.source}
              </p>
            )}
            {issue.description && <p className="mt-5 max-w-[72ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-muted">{issue.description}</p>}
            {lastSession && (
              <section className="mt-5 border-t border-lining-faint pt-3" aria-label="Latest agent session">
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Glint size={12} label="" /><span className="font-medium text-ink">{lastSession.agentName}</span><SessionBadge status={lastSession.status} />
                  <span className="ml-auto text-ink-subtle" title={new Date(lastSession.createdAt).toLocaleString()}>{relTime(lastSession.createdAt)} ago</span>
                </div>
                {lastSession.events.at(-1) && <p className="mt-1.5 truncate font-mono text-xs text-ink-muted">{lastSession.events.at(-1)!.message}</p>}
              </section>
            )}
            {data.comments.length > 0 && (
              <section className="mt-5" aria-label="Recent comments">
                <h3 className="text-micro font-medium uppercase tracking-[0.4px] text-ink-subtle">Recent comments</h3>
                <ul className="mt-2 divide-y divide-lining-faint">
                  {data.comments.slice(-3).map((c) => (
                    <li key={c.id} className="py-2 text-body text-ink-muted">
                      <span className="flex items-center gap-1.5 text-xs text-ink-subtle">
                        {c.actorType === "agent" && <Glint size={12} label="" />}{names.actor(c.actorType, c.actorId)} · {relTime(c.createdAt)}
                      </span>
                      <span className="mt-0.5 line-clamp-3 block whitespace-pre-wrap">{c.body}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!issue.description && !lastSession && data.comments.length === 0 && (
              <div className="mt-4 border-t border-lining-faint">
                <EmptyState compact title="Nothing else yet" reason="No description, comments or agent activity on this issue yet." />
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
