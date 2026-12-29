"use client";

import { Button, Input, Row, Section, Textarea } from "@tallyline/silver-lining/react";
import { findPath, type IssueState } from "@tallyline/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRegisterActions } from "@/components/app/actions";
import { useIssueEdit, useMerged } from "@/components/app/issue-store";
import { useIssueEditors } from "@/components/app/pickers";
import { useMeta, useNames } from "@/components/app/providers";
import { ProjectIcon } from "@/components/project-icon";
import { useToast } from "@/components/app/toast";
import { Assignee, Glint, Kbd, PriorityGlyph, StateGlyph } from "@/components/app/ui";
import type { IssueDetail } from "@/components/app/peek-panel";
import { recordRecent } from "@/components/command-palette";
import { AgentQuestions, BreakdownButton, PrBriefButton, SummarizeButton } from "@/components/issue-detail-client";
import { RelationsSection, SuggestionChips } from "@/components/issue-relations";
import { SessionTimeline, type Outcome, type Session } from "@/components/session-timeline";
import { PRIORITY_LABEL, relTime, STATE_LABEL } from "@/lib/format";
import { issueLink } from "@/lib/issue-link";
import { Markdown } from "@/lib/markdown";

export interface DetailComment { id: string; body: string; actorType: string; actorId: string | null; createdAt: string; pending?: boolean }
export interface DetailEvent { id: number; action: string; actorType: string; actorId: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; createdAt: string }
type Child = { key: string; title: string };
export interface PullRequestLink { repo: string; number: number; title: string; state: "draft" | "open" | "merged" | "closed"; url: string | null }
export type FullIssue = IssueDetail & { id?: string; children: Child[]; parentId?: string | null; pullRequests?: PullRequestLink[] };

const abs = (iso: string) => new Date(iso).toLocaleString();

interface Entry {
  id: string;
  at: string;
  actorType: string;
  actorId: string | null;
  kind: "comment" | "event";
  comment?: DetailComment;
  event?: DetailEvent;
  repeat?: number;
}

function draftGet(k: string): string {
  try { return localStorage.getItem(k) ?? ""; } catch { return ""; }
}
function draftSet(k: string, v: string) {
  try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* ignore */ }
}

export function IssueDetailView({
  issue: serverIssue, comments, events, sessions, feedError,
}: { issue: FullIssue; comments: DetailComment[]; events: DetailEvent[]; sessions: Session[]; feedError?: boolean }) {
  const router = useRouter();
  const meta = useMeta();
  const names = useNames();
  const toast = useToast();
  const apply = useIssueEdit();
  const editors = useIssueEditors();
  const issue = useMerged(serverIssue);
  const like = { ...issue, assigneeType: issue.assigneeType, assigneeId: issue.assigneeId };
  const assigneeName = names.assignee(issue.assigneeType, issue.assigneeId);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState("");
  const [local, setLocal] = useState<DetailComment[]>([]);
  const stateBtn = useRef<HTMLButtonElement>(null);
  const prioBtn = useRef<HTMLButtonElement>(null);
  const assignBtn = useRef<HTMLButtonElement>(null);
  const labelBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => recordRecent(issue.key), [issue.key]);

  const teamBtn = useRef<HTMLButtonElement>(null);
  const copyLink = () => {
    void navigator.clipboard?.writeText(issueLink(issue, window.location.href));
    toast.push({ message: `Link to ${issue.key} copied` });
  };
  // the issue menu is the command palette: link and team live there too
  useRegisterActions(
    "issue-detail",
    [
      { id: "copy-link", label: "Copy link", group: "Issue" },
      { id: "team", label: "Change team", group: "Issue" },
    ],
    (id) => {
      if (id === "copy-link") copyLink();
      else if (id === "team") setTimeout(() => teamBtn.current?.click(), 0);
    },
  );
  useEffect(() => setLocal([]), [comments]);

  // single-key shortcuts on this issue (Silver Lining section 7)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "s") { e.preventDefault(); stateBtn.current?.click(); }
      else if (e.key === "p") { e.preventDefault(); prioBtn.current?.click(); }
      else if (e.key === "a") { e.preventDefault(); assignBtn.current?.click(); }
      else if (e.key === "l") { e.preventDefault(); labelBtn.current?.click(); }
      else if (e.key === "e") { e.preventDefault(); setEditingTitle(true); }
      else if (e.key === "d") { e.preventDefault(); startDesc(); }
      else if (e.key === "Escape") router.push("/issues");
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function startDesc() {
    setDescDraft(draftGet(`tl:draft:desc:${issue.key}`) || issue.description || "");
    setEditingDesc(true);
  }
  useEffect(() => {
    if (!editingDesc) return;
    const t = setInterval(() => draftSet(`tl:draft:desc:${issue.key}`, descDraft === (issue.description ?? "") ? "" : descDraft), 2000);
    return () => clearInterval(t);
  }, [editingDesc, descDraft, issue.key, issue.description]);
  function saveDesc() {
    draftSet(`tl:draft:desc:${issue.key}`, "");
    setEditingDesc(false);
    const v = descDraft.trim() ? descDraft : null;
    if (v !== (issue.description ?? null)) void apply([{ key: issue.key, version: issue.version, patch: { description: v }, prior: { description: issue.description ?? null } }], `${issue.key} description saved`);
  }

  // ----- activity: comments + events merged, bursts grouped -----
  const entries = useMemo<Entry[]>(() => {
    const raw: Entry[] = [
      ...[...comments, ...local].map((c) => ({ id: `c-${c.id}`, at: c.createdAt, actorType: c.actorType, actorId: c.actorId, kind: "comment" as const, comment: c })),
      ...events
        .filter((e) => !["session_update", "commented"].includes(e.action))
        .map((e) => ({ id: `e-${e.id}`, at: e.createdAt, actorType: e.actorType, actorId: e.actorId, kind: "event" as const, event: e })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    // collapse repeated identical system comments ("picked up via local adapter" x2)
    const out: Entry[] = [];
    for (const e of raw) {
      const prev = out.at(-1);
      if (prev && e.kind === "comment" && prev.kind === "comment" && e.actorType === "system" && prev.actorType === "system" && e.comment!.body === prev.comment!.body) prev.repeat = (prev.repeat ?? 1) + 1;
      else out.push(e);
    }
    return out;
  }, [comments, local, events]);

  const outcomes = useMemo(() => {
    const m: Record<string, Outcome> = {};
    for (const e of events) {
      const a = e.after as { dispatchId?: string; branch?: string; pr?: string; reason?: string } | null;
      if (a?.dispatchId && (e.action === "dispatch_completed" || e.action === "dispatch_failed")) {
        m[a.dispatchId] = { ...(a.branch ? { branch: a.branch } : {}), ...(a.pr ? { pr: a.pr } : {}), ...(a.reason ? { reason: a.reason } : {}) };
      }
    }
    return m;
  }, [events]);

  async function rerun(s: Session) {
    let res: Response;
    try {
      res = await fetch(`/api/issues/${issue.key}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ assigneeType: "agent", assigneeId: s.agentId }) });
    } catch {
      return toast.push({ error: true, message: `Could not re-run ${s.agentName}: the server rejected the request.` });
    }
    if (!res.ok) return toast.push({ error: true, message: `Could not re-run ${s.agentName}: the server rejected the request.` });
    toast.push({ message: `Re-dispatched to ${s.agentName}: a new session is starting` });
    router.refresh();
  }

  // ----- comment composer with @mention autocomplete -----
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [mention, setMention] = useState<{ q: string; start: number } | null>(null);
  const [mi, setMi] = useState(0);
  const ta = useRef<HTMLTextAreaElement>(null);
  const commentBox = () => ta.current;
  useEffect(() => setBody(draftGet(`tl:draft:comment:${issue.key}`)), [issue.key]);
  useEffect(() => {
    const t = setTimeout(() => draftSet(`tl:draft:comment:${issue.key}`, body), 2000);
    return () => clearTimeout(t);
  }, [body, issue.key]);
  const mentionOptions = useMemo(() => {
    if (!mention) return [];
    const q = mention.q.toLowerCase();
    return [
      ...meta.agents.map((a) => ({ id: a.id, name: a.name, agent: true })),
      ...meta.members.map((m) => ({ id: m.userId, name: m.name.split(" ")[0]!.toLowerCase(), agent: false })),
    ].filter((o) => o.name.toLowerCase().includes(q)).slice(0, 6);
  }, [mention, meta]);

  function onChange(v: string, caret: number) {
    setBody(v);
    const m = /(^|\s)@([\w-]*)$/.exec(v.slice(0, caret));
    setMention(m ? { q: m[2]!, start: caret - m[2]!.length - 1 } : null);
    setMi(0);
  }
  function insertMention(name: string) {
    const box = commentBox();
    if (!mention || !box) return;
    const caret = box.selectionStart;
    const next = `${body.slice(0, mention.start)}@${name} ${body.slice(caret)}`;
    setBody(next);
    setMention(null);
    const pos = mention.start + name.length + 2;
    requestAnimationFrame(() => { const el = commentBox(); el?.focus(); el?.setSelectionRange(pos, pos); });
  }
  async function submit() {
    const text = body.trim();
    if (!text || sending) return;
    setSending(true);
    const pending: DetailComment = { id: `pending-${Date.now()}`, body: text, actorType: "human", actorId: meta.userId, createdAt: new Date().toISOString(), pending: true };
    setLocal((l) => [...l, pending]);
    setBody("");
    draftSet(`tl:draft:comment:${issue.key}`, "");
    let res: Response;
    try {
      res = await fetch(`/api/issues/${issue.key}/comments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: text }) });
    } catch {
      setLocal((l) => l.filter((c) => c.id !== pending.id));
      setBody(text);
      setSending(false);
      return toast.push({ error: true, message: "Comment not posted: the network dropped the request. Your text is back in the box." });
    }
    setSending(false);
    if (!res.ok) {
      setLocal((l) => l.filter((c) => c.id !== pending.id));
      setBody(text);
      return toast.push({ error: true, message: "Comment not posted: the server rejected it. Your text is back in the box." });
    }
    router.refresh();
  }

  const revert = useCallback(
    (e: DetailEvent) => {
      const before = (e.before as { state?: IssueState } | null)?.state;
      if (before) void apply([{ key: issue.key, version: issue.version, patch: { state: before }, prior: { state: issue.state } }], `Reverted ${names.actor(e.actorType, e.actorId)}'s change: back to ${STATE_LABEL[before]}`);
    },
    [apply, issue.key, issue.state, issue.version, names],
  );

  const actorLine = (type: string, id: string | null, at: string, extra?: ReactNode) => (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-ink-subtle">
      {type === "agent" && (
        <a href="#sessions" title={`${names.actor(type, id)}: see its session`} className="inline-flex"><Glint size={12} label={`Agent ${names.actor(type, id)}`} /></a>
      )}
      <span className="font-medium text-ink-muted">{names.actor(type, id)}</span>
      {extra}
      <time dateTime={at} title={abs(at)} suppressHydrationWarning>{relTime(at)} ago</time>
    </span>
  );

  const renderEvent = (e: DetailEvent): ReactNode => {
    const b = e.before as Record<string, string> | null;
    const a = e.after as Record<string, string> | null;
    switch (e.action) {
      case "state_changed": {
        const canRevert = e.actorType === "agent" && b?.state && a?.state === issue.state && findPath(issue.state, b.state as IssueState) !== null;
        return (
          <span className="flex flex-wrap items-center gap-2 text-body text-ink-muted">
            changed state
            <span className="inline-flex items-center gap-1 rounded-xs bg-surface-2 px-1.5 py-0.5 text-xs"><StateGlyph state={(b?.state ?? "backlog") as IssueState} labelled={false} size={12} />{STATE_LABEL[b?.state ?? ""] ?? b?.state}</span>
            <span aria-hidden>→</span>
            <span className="inline-flex items-center gap-1 rounded-xs bg-surface-2 px-1.5 py-0.5 text-xs"><StateGlyph state={(a?.state ?? "backlog") as IssueState} labelled={false} size={12} />{STATE_LABEL[a?.state ?? ""] ?? a?.state}</span>
            {canRevert && <Button size="sm" onClick={() => revert(e)}>Revert</Button>}
          </span>
        );
      }
      case "team_changed": return <span className="text-body text-ink-muted">moved this issue from <span className="font-mono text-xs">{b?.key}</span> to <span className="font-mono text-xs">{a?.key}</span></span>;
      case "created": return <span className="text-body text-ink-muted">created this issue{issue.source !== "web" ? ` via ${issue.source}` : ""}</span>;
      case "dispatched": return <span className="text-body text-ink-muted">dispatched to <strong className="font-medium text-ink">{(a as { agent?: string } | null)?.agent ?? "an agent"}</strong> ({(a as { trigger?: string } | null)?.trigger})</span>;
      case "dispatch_completed": return <span className="text-body text-healthy">finished its session</span>;
      case "dispatch_failed": return <span className="text-body text-urgent">session failed{(a as { reason?: string } | null)?.reason ? `: ${(a as { reason?: string }).reason}` : ""}</span>;
      default: return <span className="text-body text-ink-muted">{e.action.replace(/_/g, " ")}</span>;
    }
  };

  // group 3+ consecutive agent entries within 2 minutes into one summary
  const timeline = useMemo(() => {
    const out: (Entry | { group: Entry[]; id: string })[] = [];
    let run: Entry[] = [];
    const flush = () => {
      if (run.length >= 3) out.push({ group: run, id: `g-${run[0]!.id}` });
      else out.push(...run);
      run = [];
    };
    for (const e of entries) {
      const prev = run.at(-1);
      if (e.actorType === "agent" && (!prev || (prev.actorId === e.actorId && Date.parse(e.at) - Date.parse(prev.at) < 120_000))) run.push(e);
      else { flush(); if (e.actorType === "agent") run.push(e); else out.push(e); }
    }
    flush();
    return out;
  }, [entries]);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const renderEntry = (e: Entry) =>
    e.kind === "comment" && e.actorType === "system" ? (
      <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 py-1 pl-3">
        {actorLine(e.actorType, e.actorId, e.at, e.repeat && e.repeat > 1 ? <span>×{e.repeat}</span> : null)}
        <span className="text-body text-ink-muted">{e.comment!.body}</span>
      </li>
    ) : e.kind === "comment" ? (
      <li key={e.id} className={`border-b border-b-lining-faint py-3 ${e.actorType === "agent" ? "border-l-2 border-l-accent pl-3" : ""} ${e.comment!.pending ? "opacity-70" : ""}`}>
        {actorLine(e.actorType, e.actorId, e.at, e.repeat && e.repeat > 1 ? <span>×{e.repeat}</span> : e.comment!.pending ? <span>sending</span> : null)}
        <div className="mt-1.5"><Markdown source={e.comment!.body} /></div>
      </li>
    ) : (
      <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1 pl-3">
        {actorLine(e.actorType, e.actorId, e.at)}
        {renderEvent(e.event!)}
      </li>
    );

  const propRow = "flex w-full items-center gap-2 text-left text-ink";
  const propBtn = "-mx-2.5 mt-0.5 w-[calc(100%+1.25rem)]";
  const linkFocus = "rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  const team = meta.teams.find((t) => t.id === issue.teamId);
  const cycle = meta.cycles.find((c) => c.id === issue.cycleId);
  const project = meta.projects.find((p) => p.id === issue.projectId);
  // a stale milestone from before a project move is not shown (the API clears it)
  const milestone = meta.milestones.find((m) => m.id === issue.milestoneId && m.projectId === issue.projectId);
  const creator = names.actor(issue.creatorType, issue.creatorId);

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="sl-glass-chrome sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--sl-gold-hairline)] px-5">
        <Link href="/issues" className={`text-body text-ink-subtle hover:text-ink ${linkFocus}`}>Issues</Link>
        <span aria-hidden className="text-ink-tertiary">/</span>
        {project && <span title={`Project: ${project.name}`} className="flex"><ProjectIcon name={project.name} iconUrl={project.iconUrl} size={20} /></span>}
        <span className="rounded-xs bg-surface-2 px-1.5 py-0.5 font-mono text-micro text-ink-muted">{issue.key}</span>
        <Button size="sm" variant="ghost" onClick={copyLink}>Copy link</Button>
        <span className="ml-auto hidden items-center gap-2 text-micro text-ink-subtle md:flex"><span><Kbd>s</Kbd> state</span><span><Kbd>p</Kbd> priority</span><span><Kbd>a</Kbd> assign</span><span><Kbd>e</Kbd> title</span><span><Kbd>d</Kbd> description</span></span>
      </header>
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="min-w-0">
            {editingTitle ? (
              <Input
                autoFocus defaultValue={issue.title} label="Issue title" labelHidden
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { const v = e.currentTarget.value.trim(); if (v && v !== issue.title) editors.setTitle(like, v); setEditingTitle(false); }
                  else if (e.key === "Escape") { e.stopPropagation(); setEditingTitle(false); }
                }}
                className="h-auto! py-1 font-display text-2xl! font-semibold leading-tight"
              />
            ) : (
              <h1 className="font-display text-2xl font-semibold leading-tight tracking-[-0.4px]">
                <Button variant="ghost" onClick={() => setEditingTitle(true)} title="Edit title (e)" className="h-auto! min-h-8 w-full whitespace-normal! py-1"><span className="w-full text-left font-display text-2xl font-semibold leading-tight tracking-[-0.4px] text-ink">{issue.title}</span></Button>
              </h1>
            )}
            {issue.creatorType === "agent" && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                <Glint size={12} label={`Filed by agent ${creator}`} />
                Filed by <span className="font-medium text-ink">{creator}</span> via {issue.source}
                <time dateTime={issue.createdAt} title={abs(issue.createdAt)} className="text-ink-subtle" suppressHydrationWarning>{relTime(issue.createdAt)} ago</time>
              </p>
            )}

            <section aria-label="Description" className="mt-8">
              {editingDesc ? (
                <div>
                  <Textarea
                    autoFocus value={descDraft} onChange={(e) => setDescDraft(e.target.value)} label="Description (markdown)" labelHidden rows={10}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); saveDesc(); }
                      else if (e.key === "Escape") { e.stopPropagation(); setEditingDesc(false); }
                    }}
                    className="font-mono"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <Button variant="primary" onClick={saveDesc}>Save description</Button>
                    <Button variant="ghost" onClick={() => setEditingDesc(false)}>Cancel</Button>
                    <span className="ml-auto text-micro text-ink-subtle">Markdown · <Kbd>⌘⏎</Kbd> save · draft auto-saves</span>
                  </div>
                </div>
              ) : issue.description ? (
                <div className="group relative">
                  <Markdown source={issue.description} />
                  <Button size="sm" variant="ghost" onClick={startDesc} className="mt-2">Edit description <Kbd>d</Kbd></Button>
                </div>
              ) : (
                <Button variant="secondary" onClick={startDesc} className="h-auto min-h-20 w-full justify-start border-dashed p-4"><span className="w-full text-left text-sm text-ink-subtle">Add a description. What is wrong, and how will we know it is fixed?</span></Button>
              )}
            </section>

            <SuggestionChips issueKey={issue.key} onApplied={() => router.refresh()} />
            <SummarizeButton issueKey={issue.key} />
            <PrBriefButton issueKey={issue.key} />
            <BreakdownButton issueKey={issue.key} parentId={serverIssue.id} onCreated={() => router.refresh()} />

            {serverIssue.children.length > 0 && (
              <Section title="Sub-issues" count={serverIssue.children.length} className="mt-8">
                <ul className="mt-2">
                  {serverIssue.children.map((c) => (
                    <Row as="li" key={c.key}><Link href={`/issues/${c.key}`} className={`flex min-w-0 flex-1 items-center gap-3 hover:text-ink ${linkFocus}`}><span className="font-mono text-xs text-ink-subtle">{c.key}</span><span className="truncate">{c.title}</span></Link></Row>
                  ))}
                </ul>
              </Section>
            )}

            <RelationsSection issueKey={issue.key} />

            {(serverIssue.pullRequests?.length ?? 0) > 0 && (
              <Section title="Pull requests" count={serverIssue.pullRequests!.length} className="mt-8">
                <ul className="mt-2">
                  {serverIssue.pullRequests!.map((p) => (
                    <Row as="li" key={`${p.repo}#${p.number}`}>
                      <a href={p.url ?? undefined} target="_blank" rel="noreferrer noopener" className={`flex min-w-0 flex-1 items-center gap-3 hover:text-ink ${linkFocus}`}>
                        <span className="font-mono text-xs tabular-nums text-ink-subtle">#{p.number}</span>
                        <span className="truncate">{p.title}</span>
                        <span className="ml-auto shrink-0 rounded-full border border-lining px-2 text-xs capitalize text-ink-subtle">{p.state}</span>
                      </a>
                    </Row>
                  ))}
                </ul>
              </Section>
            )}

            <AgentQuestions issueKey={issue.key} />

            <SessionTimeline
              issueKey={issue.key}
              projectId={issue.projectId}
              initial={sessions}
              outcomes={outcomes}
              onRerun={(s) => void rerun(s)}
              onReassign={(a) => editors.pickAssignee(a, [like])}
            />

            <Section title="Activity" className="mt-8">
              {feedError && <p role="status" className="mt-2 border-y border-lining-faint py-1.5 text-xs text-ink-subtle">Part of this activity failed to load. Refresh to retry.</p>}
              <ol className="mt-3">
                {timeline.map((t) =>
                  "group" in t ? (
                    <li key={t.id} className="border-b border-lining-faint py-1">
                      <Button variant="ghost" aria-expanded={!!openGroups[t.id]} onClick={() => setOpenGroups((o) => ({ ...o, [t.id]: !o[t.id] }))} className="w-full">
                        <span className="flex w-full items-center gap-2 text-left text-ink-muted">
                          <Glint size={12} label="" />
                          <span><strong className="font-medium text-ink">{names.actor("agent", t.group[0]!.actorId)}</strong> made {t.group.length} changes</span>
                          <time className="ml-auto text-xs tabular-nums text-ink-subtle" dateTime={t.group[0]!.at} title={abs(t.group[0]!.at)} suppressHydrationWarning>{relTime(t.group[0]!.at)} ago</time>
                          <span aria-hidden className="text-ink-subtle">{openGroups[t.id] ? "−" : "+"}</span>
                        </span>
                      </Button>
                      {openGroups[t.id] && <ol className="mt-2">{t.group.map(renderEntry)}</ol>}
                    </li>
                  ) : (
                    renderEntry(t)
                  ),
                )}
              </ol>
              <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="relative mt-4">
                <Textarea
                  id="comment-box" ref={ta} label="Comment" labelHidden value={body} rows={3}
                  placeholder="Leave a comment. Mention an agent with @ to hand it this issue."
                  aria-autocomplete="list" aria-controls={mention ? "mention-list" : undefined}
                  onChange={(e) => onChange(e.target.value, e.target.selectionStart)}
                  onKeyDown={(e) => {
                    if (mention && mentionOptions.length) {
                      if (e.key === "ArrowDown") { e.preventDefault(); setMi((i) => Math.min(i + 1, mentionOptions.length - 1)); return; }
                      if (e.key === "ArrowUp") { e.preventDefault(); setMi((i) => Math.max(i - 1, 0)); return; }
                      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); insertMention(mentionOptions[mi]!.name); return; }
                      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setMention(null); return; }
                    }
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void submit(); }
                  }}
                  />
                {mention && mentionOptions.length > 0 && (
                  <ul id="mention-list" role="listbox" aria-label="Mention" className="absolute bottom-full left-0 z-10 mb-1 w-64 overflow-hidden rounded-md border border-lining-strong bg-surface-3 p-1">
                    {mentionOptions.map((o, i) => (
                      <li key={o.id} role="option" aria-selected={i === mi} onMouseDown={(e) => { e.preventDefault(); insertMention(o.name); }} className={`flex h-8 cursor-pointer items-center gap-2 rounded-xs px-2 text-body ${i === mi ? "bg-surface-4 text-ink" : "text-ink-muted"}`}>
                        <Assignee type={o.agent ? "agent" : "human"} name={o.name} size={16} />@{o.name}{o.agent && <span className="ml-auto text-micro text-ink-subtle">agent</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-micro text-ink-subtle"><Kbd>⌘⏎</Kbd> to comment · draft auto-saves</span>
                  <Button type="submit" variant="primary" disabled={sending || !body.trim()}>Comment</Button>
                </div>
              </form>
            </Section>
          </div>

          <aside aria-label="Properties" className="border-t border-lining-faint pt-6 lg:sticky lg:top-0 lg:self-start lg:border-l lg:border-t-0 lg:pl-7 lg:pt-1">
            <h2 className="px-2 pb-2 text-micro font-medium uppercase tracking-[0.4px] text-ink-subtle">Properties</h2>
            <div className="space-y-0.5">
              <Button ref={stateBtn} variant="ghost" className="w-full" onClick={(e) => editors.pickState(e.currentTarget, [like])} aria-label={`State: ${STATE_LABEL[issue.state]}. Change`}>
                <span className={propRow}><StateGlyph state={issue.state} labelled={false} />{STATE_LABEL[issue.state]}<span className="ml-auto"><Kbd glyph="s" /></span></span>
              </Button>
              <Button ref={prioBtn} variant="ghost" className="w-full" onClick={(e) => editors.pickPriority(e.currentTarget, [like])} aria-label={`Priority: ${PRIORITY_LABEL[issue.priority]}. Change`}>
                <span className={propRow}><PriorityGlyph priority={issue.priority} labelled={false} />{PRIORITY_LABEL[issue.priority]}<span className="ml-auto"><Kbd glyph="p" /></span></span>
              </Button>
              <Button ref={assignBtn} variant="ghost" className="w-full" onClick={(e) => editors.pickAssignee(e.currentTarget, [like])} aria-label={`Assignee: ${assigneeName ?? "Unassigned"}${issue.assigneeType === "agent" ? " agent" : ""}. Change`}>
                <span className={propRow}><span aria-hidden className="inline-flex"><Assignee type={issue.assigneeType} name={assigneeName} size={16} /></span>{assigneeName ?? "Unassigned"}{issue.assigneeType === "agent" && <span className="text-xs text-ink-subtle"> agent</span>}<span className="ml-auto"><Kbd glyph="a" /></span></span>
              </Button>
            </div>
            <dl className="mt-4 space-y-3 px-2 text-body">
              <div>
                <dt className="text-xs text-ink-subtle">Team</dt>
                <dd><Button ref={teamBtn} variant="ghost" size="sm" className={propBtn} onClick={(e) => editors.pickTeam(e.currentTarget, [like])}><span className="flex w-full items-center text-left text-ink"><span className="sr-only">Change team: </span>{team ? <span className="flex items-center gap-2"><span className="font-mono text-xs text-ink-muted">{team.key}</span>{team.name}</span> : <span className="text-ink-subtle">No team</span>}</span></Button></dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Labels</dt>
                <dd className="mt-1">
                  <Button ref={labelBtn} variant="ghost" className="-mx-2.5 h-auto! min-h-7 w-[calc(100%+1.25rem)] py-0.5" onClick={(e) => editors.pickLabels(e.currentTarget, [like])}><span className="flex w-full text-left"><span className="sr-only">Edit labels: </span>
                    {issue.labels.length === 0 ? <span className="text-ink-subtle">None — press l</span> : (
                      <ul className="flex flex-wrap gap-1.5">{issue.labels.map((l) => <li key={l.id} className="flex items-center gap-1.5 rounded-full border border-lining px-2 py-0.5 text-xs text-ink-muted"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: l.color }} />{l.name}</li>)}</ul>
                    )}
                  </span></Button>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Cycle</dt>
                <dd><Button variant="ghost" size="sm" className={propBtn} onClick={(e) => editors.pickCycle(e.currentTarget, [like])}><span className="flex w-full items-center text-left text-ink"><span className="sr-only">Change cycle: </span>{cycle ? `${meta.teams.find((t) => t.id === cycle.teamId)?.key ?? ""} Cycle ${cycle.number}${cycle.name ? ` · ${cycle.name}` : ""}` : <span className="text-ink-subtle">No cycle</span>}</span></Button></dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Project</dt>
                <dd><Button variant="ghost" size="sm" className={propBtn} onClick={(e) => editors.pickProject(e.currentTarget, [like])}><span className="flex w-full items-center text-left text-ink"><span className="sr-only">Change project: </span>{project ? <span className="flex items-center gap-2"><ProjectIcon name={project.name} iconUrl={project.iconUrl} />{project.name}</span> : <span className="text-ink-subtle">No project</span>}</span></Button></dd>
              </div>
              {project && (
              <div>
                <dt className="text-xs text-ink-subtle">Milestone</dt>
                <dd><Button variant="ghost" size="sm" className={propBtn} onClick={(e) => editors.pickMilestone(e.currentTarget, [like])}><span className="flex w-full items-center text-left text-ink"><span className="sr-only">Change milestone: </span>{milestone?.title ?? <span className="text-ink-subtle">No milestone</span>}</span></Button></dd>
              </div>
              )}
              <div>
                <dt className="text-xs text-ink-subtle" aria-hidden>Estimate</dt>
                <dd><Input id="estimate" label="Estimate" labelHidden type="number" min={0} inputMode="numeric" defaultValue={issue.estimate ?? ""} key={`est-${issue.estimate}`} placeholder="none" onBlur={(e) => { const v = e.currentTarget.value === "" ? null : Math.max(0, Math.round(Number(e.currentTarget.value))); if (v !== (issue.estimate ?? null)) void apply([{ key: issue.key, version: issue.version, patch: { estimate: v }, prior: { estimate: issue.estimate ?? null } }], `${issue.key} estimate updated`); }} className="tabular-nums" /></dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle" aria-hidden>Due</dt>
                <dd><Input id="due" label="Due" labelHidden type="date" defaultValue={issue.dueDate ? issue.dueDate.slice(0, 10) : ""} key={`due-${issue.dueDate}`} onChange={(e) => { const raw = e.currentTarget.value; const v = raw ? new Date(`${raw}T12:00:00Z`).toISOString() : null; if (v === (issue.dueDate ?? null)) return; void apply([{ key: issue.key, version: issue.version, patch: { dueDate: v }, prior: { dueDate: issue.dueDate ?? null } }], `${issue.key} due date updated`); }} className="tabular-nums" /></dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Created</dt>
                <dd className="text-ink-muted" title={abs(issue.createdAt)} suppressHydrationWarning>{relTime(issue.createdAt)} ago by {creator}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-subtle">Updated</dt>
                <dd className="text-ink-muted" title={abs(issue.updatedAt)} suppressHydrationWarning>{relTime(issue.updatedAt)} ago</dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </main>
  );
}
