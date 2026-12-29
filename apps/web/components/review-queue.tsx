"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, buttonClass, Checkbox, EmptyState, Skeleton, Textarea } from "@tallyline/silver-lining/react";
import { NewPill, useLiveCount } from "@/components/app/live";
import { SessionBadge } from "@/components/app/session-badge";
import { useToast } from "@/components/app/toast";
import { Glint, Kbd, PriorityGlyph } from "@/components/app/ui";
import { SessionTimeline, type Outcome, type Session } from "@/components/session-timeline";
import { relTime } from "@/lib/format";
import { Markdown } from "@/lib/markdown";

import { isTypingTarget } from "@/lib/typing-target";
export interface QueueRow {
  id: string;
  key: string;
  title: string;
  priority: string;
  dispatchStatus: string;
  agentName: string;
  sessionAt: string;
}

interface Evidence {
  description: string | null;
  summary: { body: string; at: string } | null;
  sessions: Session[];
  outcomes: Record<string, Outcome>;
}


// Review queue (Silver Lining section 10): pending items oldest first, each with
// who asked and what changed; `a` approves, `r` sends back with a required
// note, Enter opens the full issue. Approvals are held for 8s with Undo.
export function ReviewQueue({ queue }: { queue: QueueRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const live = useLiveCount();
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [sendBack, setSendBack] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const [note, setNote] = useState("");
  const cache = useRef(new Map<string, Evidence>());
  const [evidence, setEvidence] = useState<Evidence | null>(null);

  // oldest first: the person waiting longest is at the top
  const rows = useMemo(() => [...queue].filter((r) => !gone.has(r.key)).sort((a, b) => a.sessionAt.localeCompare(b.sessionAt)), [queue, gone]);
  const cur = rows[Math.min(cursor, rows.length - 1)];
  const curKey = cur?.key;

  useEffect(() => { if (cursor > rows.length - 1) setCursor(Math.max(0, rows.length - 1)); }, [rows.length, cursor]);

  useEffect(() => {
    if (!curKey) return;
    setSendBack(false);
    setNote("");
    const hit = cache.current.get(curKey);
    setEvidence(hit ?? null);
    const ac = new AbortController();
    void (async () => {
      const get = async <T,>(p: string): Promise<T | null> => {
        try { const r = await fetch(p, { signal: ac.signal, cache: "no-store" }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
      };
      const [issue, comments, sessions, events] = await Promise.all([
        get<{ description: string | null }>(`/api/issues/${curKey}`),
        get<{ comments: { body: string; actorType: string; createdAt: string }[] }>(`/api/issues/${curKey}/comments`),
        get<{ sessions: Session[] }>(`/api/issues/${curKey}/sessions`),
        get<{ events: { action: string; after: { dispatchId?: string; branch?: string; pr?: string; reason?: string } | null }[] }>(`/api/issues/${curKey}/events`),
      ]);
      if (ac.signal.aborted) return;
      const lastAgent = [...(comments?.comments ?? [])].reverse().find((c) => c.actorType === "agent");
      const outcomes: Record<string, Outcome> = {};
      for (const e of events?.events ?? []) {
        const a = e.after;
        if (a?.dispatchId && (e.action === "dispatch_completed" || e.action === "dispatch_failed")) outcomes[a.dispatchId] = { ...(a.branch ? { branch: a.branch } : {}), ...(a.pr ? { pr: a.pr } : {}), ...(a.reason ? { reason: a.reason } : {}) };
      }
      const ev: Evidence = { description: issue?.description ?? null, summary: lastAgent ? { body: lastAgent.body, at: lastAgent.createdAt } : null, sessions: sessions?.sessions ?? [], outcomes };
      cache.current.set(curKey, ev);
      setEvidence(ev);
    })();
    return () => ac.abort();
  }, [curKey]);

  const decide = useCallback(
    (targets: QueueRow[], action: "approve" | "send_back", feedback?: string) => {
      if (!targets.length) return;
      const keys = targets.map((t) => t.key);
      setGone((g) => new Set([...g, ...keys]));
      setSelected(new Set());
      setSendBack(false);
      setNote("");
      const verb = action === "approve" ? "approved" : "sent back to the agent";
      toast.defer({
        message: `${keys.length === 1 ? keys[0] : `${keys.length} issues`} ${verb}. Held for 8 seconds`,
        onUndo: () => setGone((g) => { const n = new Set(g); for (const k of keys) n.delete(k); return n; }),
        commit: async ({ keepalive }) => {
          const results = await Promise.all(
            keys.map(async (k) => {
              try {
                const r = await fetch(`/api/issues/${k}/review`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, feedback }), ...(keepalive ? { keepalive: true } : {}) });
                return r.ok ? null : k;
              } catch { return k; }
            }),
          );
          const failed = results.filter((x): x is string => !!x);
          if (failed.length) {
            setGone((g) => { const n = new Set(g); for (const k of failed) n.delete(k); return n; });
            toast.push({ error: true, message: `${failed.join(", ")} not ${action === "approve" ? "approved" : "sent back"}: the server rejected it. The item is back in the queue.` });
          }
          router.refresh();
        },
      });
    },
    [router, toast],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = e.key;
      if (k === "j" || k === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, rows.length - 1)); }
      else if (k === "k" || k === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
      else if (k === "x" && cur) { e.preventDefault(); setSelected((s) => { const n = new Set(s); if (n.has(cur.key)) n.delete(cur.key); else n.add(cur.key); return n; }); }
      else if (k === "a" && cur) { e.preventDefault(); decide(selected.size ? rows.filter((r) => selected.has(r.key)) : [cur], "approve"); }
      else if (k === "r" && cur) { e.preventDefault(); setSendBack(true); requestAnimationFrame(() => noteRef.current?.focus()); }
      else if (k === "Enter" && cur && !(e.target instanceof HTMLElement && ["A", "BUTTON"].includes(e.target.tagName))) { e.preventDefault(); router.push(`/issues/${cur.key}`); }
      else if (k === "Escape") { if (selected.size) setSelected(new Set()); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rows, cur, selected, decide, router]);

  const selectedRows = rows.filter((r) => selected.has(r.key));
  const bulkBlocked = selectedRows.some((r) => r.dispatchStatus !== "completed");

  if (rows.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center">
        <EmptyState
          title="Nothing waiting"
          reason="Agents land finished work here. Assign an issue to an agent and its result will appear for you to approve or send back."
        />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
      <NewPill count={live.count} down={live.down} onShow={() => { live.reset(); router.refresh(); }} />
      <div className="flex min-h-0 w-full flex-col border-lining-faint max-lg:max-h-[42%] max-lg:shrink-0 max-lg:border-b lg:w-[400px] lg:shrink-0 lg:border-r">
        {selected.size > 0 && (
          <div role="toolbar" aria-label="Bulk review" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-lining-faint bg-surface-1 px-4 py-1.5">
            <span className="text-body font-medium tabular-nums">{selected.size} selected</span>
            <Button variant="primary" size="sm" disabled={bulkBlocked} onClick={() => decide(selectedRows, "approve")}>Approve {selected.size}</Button>
            {bulkBlocked && <span className="text-xs text-attention">Bulk approve needs a completed session on every item</span>}
          </div>
        )}
        <div role="list" aria-label="Review queue" className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
          {rows.map((r, i) => (
            <div key={r.key} role="listitem" data-index={i} data-cursor={i === cursor} onMouseMove={() => setCursor(i)} className={`flex items-center gap-2 border-b border-lining-faint border-l-2 px-3 py-2 ${selected.has(r.key) ? "border-l-accent" : "border-l-transparent"} ${i === cursor ? "bg-surface-2" : ""}`}>
              <Checkbox
                label={<span className="sr-only">Select {r.key}</span>}
                checked={selected.has(r.key)}
                onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(r.key)) n.delete(r.key); else n.add(r.key); return n; })}
                className="shrink-0"
              />
              <Link href={`/issues/${r.key}`} tabIndex={i === cursor ? 0 : -1} className="min-w-0 flex-1" onClick={(e) => { e.preventDefault(); setCursor(i); }}>
                <span className="flex items-center gap-2"><PriorityGlyph priority={r.priority as never} /><span className="font-mono text-xs text-ink-subtle">{r.key}</span></span>
                <span className="mt-0.5 line-clamp-2 block text-body text-ink">{r.title}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle"><Glint size={12} label="" /><span className="text-ink-muted">{r.agentName}</span><SessionBadge status={r.dispatchStatus} /><time dateTime={r.sessionAt} title={new Date(r.sessionAt).toLocaleString()} suppressHydrationWarning>waiting {relTime(r.sessionAt)}</time></span>
              </Link>
            </div>
          ))}
        </div>
        <footer className="flex h-8 shrink-0 items-center gap-3 overflow-hidden border-t border-lining-faint px-4 text-micro text-ink-subtle max-sm:hidden">
          <span><Kbd>j</Kbd> <Kbd>k</Kbd> move</span><span><Kbd>a</Kbd> approve</span><span><Kbd>r</Kbd> send back</span><span><Kbd>x</Kbd> select</span><span><Kbd>⏎</Kbd> open</span>
        </footer>
      </div>

      <section aria-label="Evidence" className="scroll-quiet min-h-0 min-w-0 flex-1 overflow-y-auto p-4 lg:p-6">
        {cur && (
          <div className="mx-auto max-w-[72ch]">
            <p className="flex items-center gap-2 text-xs text-ink-subtle"><span className="font-mono">{cur.key}</span><span>asked of</span><Glint size={12} label="" /><span className="font-medium text-ink-muted">{cur.agentName}</span></p>
            <h2 className="mt-1 font-display text-headline font-semibold leading-snug">{cur.title}</h2>
            {!evidence ? (
              <div role="status" aria-busy="true" aria-label="Loading evidence" className="mt-4 space-y-3"><Skeleton shape="block" height="5rem" width="100%" /><Skeleton shape="block" height="7rem" width="100%" /></div>
            ) : (
              <>
                <section aria-label="Agent summary" className="mt-4 border-t border-lining-faint pt-3">
                  <h3 className="text-xs font-medium text-ink-subtle">What the agent reported</h3>
                  {evidence.summary ? (
                    <div className="mt-1.5"><Markdown source={evidence.summary.body} /><p className="mt-1 text-xs text-ink-subtle" suppressHydrationWarning>{cur.agentName} · {relTime(evidence.summary.at)} ago</p></div>
                  ) : (
                    <p className="mt-1.5 text-body text-attention">No summary from {cur.agentName}. Open the issue before approving.</p>
                  )}
                </section>
                {evidence.description && (<section aria-label="Request" className="mt-4"><h3 className="text-xs font-medium text-ink-subtle">The request</h3><div className="mt-1"><Markdown source={evidence.description} /></div></section>)}
                <SessionTimeline issueKey={cur.key} initial={evidence.sessions} outcomes={evidence.outcomes} onRerun={() => router.push(`/issues/${cur.key}`)} onReassign={() => router.push(`/issues/${cur.key}`)} />
              </>
            )}
            <div
              data-review-decision-bar
              className={`sl-glass-chrome sticky bottom-0 -mx-4 mt-6 border-t border-[var(--sl-gold-hairline)] px-4 py-3 lg:-mx-6 lg:px-6 ${
                sendBack ? "scroll-mb-48" : "scroll-mb-16"
              }`}
            >
              {sendBack ? (
                <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) decide([cur], "send_back", note.trim()); }}>
                  <Textarea
                    id="send-back-note"
                    ref={noteRef}
                    label={`What should ${cur.agentName} change? (required)`}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); e.currentTarget.blur(); setSendBack(false); } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); if (note.trim()) decide([cur], "send_back", note.trim()); } }}
                    className="h-auto resize-y py-2"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <Button type="submit" variant="primary" disabled={!note.trim()}>Send back to agent</Button>
                    <Button variant="ghost" onClick={() => setSendBack(false)} kbd="Esc">Cancel</Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" onClick={() => decide([cur], "approve")} kbd="a">Approve {cur.key}</Button>
                  <Button onClick={() => { setSendBack(true); requestAnimationFrame(() => noteRef.current?.focus()); }} kbd="r">Send back to agent</Button>
                  <Link href={`/issues/${cur.key}`} className={buttonClass({ variant: "ghost" })}>Open full issue <kbd className="font-mono text-micro opacity-70">⏎</kbd></Link>
                  <span className="ml-auto text-xs text-ink-subtle">Held for 8s: undo with <Kbd>⌘Z</Kbd></span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
