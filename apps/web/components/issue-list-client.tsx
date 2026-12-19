"use client";

import { Button, Checkbox, EmptyState, Input } from "@tallyline/silver-lining/react";
import { BlockedBadge } from "@/components/issue-relations";
import type { IssueState, Priority } from "@tallyline/types";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRegisterActions } from "./app/actions";
import { useMerged, useOverrides } from "./app/issue-store";
import { NewPill, useLiveCount } from "./app/live";
import { type IssueLike, useIssueEditors } from "./app/pickers";
import { useMeta, useNames, usePeek } from "./app/providers";
import { ProjectIcon } from "./project-icon";
import { Assignee, Glint, Kbd, PriorityGlyph, StateGlyph } from "./app/ui";
import { PRIORITY_LABEL, relTime, STATE_LABEL } from "@/lib/format";

import { apiQuery, parseFilters } from "@/lib/filters";
import { IconPeek } from "./app/icons";

import { isTypingTarget } from "@/lib/typing-target";
const FILTER_PARAMS = ["state", "priority", "assignee", "label", "project", "cycle", "team", "source", "q"] as const;

export interface ListLabel {
  id: string;
  name: string;
  color: string;
}

export interface ListIssue {
  key: string;
  title: string;
  state: IssueState;
  priority: Priority;
  creatorType?: string;
  creatorId?: string | null;
  assigneeType?: "human" | "agent" | null;
  assigneeId?: string | null;
  teamId?: string;
  cycleId?: string | null;
  projectId?: string | null;
  source?: string;
  occurrenceCount?: number;
  triageSuggestion?: { action: "accept" | "decline"; reason: string } | null;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
  dueDate?: string | null;
  labels?: ListLabel[];
  /** U19: an unfinished issue blocks this one (set by the list API) */
  blocked?: boolean;
}

export interface IssueGroup {
  key: string;
  label: string;
  issues: ListIssue[];
}

type Mode = "list" | "triage";

const STATE_ORDER: IssueState[] = ["in_progress", "in_review", "todo", "backlog", "triage", "done", "canceled", "duplicate"];
const PRIO_ORDER: Priority[] = ["urgent", "high", "medium", "low", "none"];
const DENSITY: Record<string, number> = { compact: 32, default: 36, comfortable: 40 };


function sortIssues(list: ListIssue[], sort: string | null): ListIssue[] {
  if (sort === "priority") return [...list].sort((a, b) => PRIO_ORDER.indexOf(a.priority) - PRIO_ORDER.indexOf(b.priority));
  if (sort === "updated") return [...list].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  return list;
}

export function IssueListClient({
  issues,
  groups: fixedGroups,
  mode = "list",
  nextCursor = null,
  emptyAction,
}: {
  issues: ListIssue[];
  groups?: IssueGroup[] | undefined;
  mode?: Mode;
  nextCursor?: string | null;
  emptyAction?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const meta = useMeta();
  const names = useNames();
  const peek = usePeek();
  const editors = useIssueEditors();
  const live = useLiveCount();
  const overrides = useOverrides();
  const filters = useMemo(() => parseFilters(search), [search]);
  const viewKey = `tl:view:${pathname}?${[...search.entries()].filter(([k]) => k !== "cursor").map(([k, v]) => `${k}=${v}`).join("&")}`;

  const [extra, setExtra] = useState<ListIssue[]>([]);
  const [more, setMore] = useState<string | null>(nextCursor);
  const [cursor, setCursor] = useState(0);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [density, setDensity] = useState("default");
  const [layout, setLayout] = useState<"list" | "board">("list");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setExtra([]);
    setMore(nextCursor);
  }, [issues, nextCursor]);

  useEffect(() => {
    try {
      const d = localStorage.getItem("tl:density");
      if (d && d in DENSITY) setDensity(d);
    } catch { /* ignore */ }
    const onDensity = (e: Event) => setDensity((e as CustomEvent<string>).detail);
    window.addEventListener("tl:density", onDensity);
    return () => window.removeEventListener("tl:density", onDensity);
  }, []);

  // client-side filters the API can't express (unassigned / any agent / any human)
  const all = useMemo(() => {
    let l = [...issues, ...extra];
    // triage: an accepted or declined item leaves the queue immediately, so `a` a `a` a clears it
    if (mode === "triage") l = l.filter((i) => (overrides[i.key]?.state ?? i.state) === "triage");
    if (filters.assignee === "none") l = l.filter((i) => !i.assigneeId);
    else if (filters.assignee === "agent") l = l.filter((i) => i.assigneeType === "agent");
    else if (filters.assignee === "human") l = l.filter((i) => i.assigneeType === "human");
    return l;
  }, [issues, extra, filters.assignee, mode, overrides]);

  const groups: IssueGroup[] | undefined = useMemo(() => {
    if (fixedGroups) return fixedGroups;
    const by = filters.group;
    if (!by || by === "none") return undefined;
    const sorted = sortIssues(all, filters.sort);
    const bucket = new Map<string, ListIssue[]>();
    const keyOf = (i: ListIssue) =>
      by === "state" ? i.state : by === "priority" ? i.priority : by === "assignee" ? (i.assigneeId ?? "none") : by === "project" ? (i.projectId ?? "none") : (i.cycleId ?? "none");
    for (const i of sorted) bucket.set(keyOf(i), [...(bucket.get(keyOf(i)) ?? []), i]);
    const label = (k: string) =>
      by === "state" ? STATE_LABEL[k]! : by === "priority" ? PRIORITY_LABEL[k]! : by === "assignee" ? (k === "none" ? "Unassigned" : (meta.members.find((m) => m.userId === k)?.name ?? meta.agents.find((a) => a.id === k)?.name ?? "Unknown")) : by === "project" ? (k === "none" ? "No project" : (meta.projects.find((p) => p.id === k)?.name ?? "Unknown")) : k === "none" ? "No cycle" : (() => { const c = meta.cycles.find((x) => x.id === k); return c ? `${meta.teams.find((t) => t.id === c.teamId)?.key ?? ""} Cycle ${c.number}${c.name ? ` · ${c.name}` : ""}` : "Unknown"; })();
    const order = by === "state" ? STATE_ORDER : by === "priority" ? PRIO_ORDER : [...bucket.keys()].sort((a, b) => (a === "none" ? 1 : b === "none" ? -1 : label(a).localeCompare(label(b))));
    return order.filter((k) => bucket.has(k)).map((k) => ({ key: k, label: label(k), issues: bucket.get(k)! }));
  }, [fixedGroups, filters.group, filters.sort, all, meta]);

  const flat = useMemo(() => (groups ? groups.flatMap((g) => g.issues) : sortIssues(all, filters.sort)), [groups, all, filters.sort]);
  const cur = flat[Math.min(cursor, flat.length - 1)];
  const targets = useMemo<ListIssue[]>(() => (selected.size ? flat.filter((i) => selected.has(i.key)) : cur ? [cur] : []), [selected, flat, cur]);

  // merged (optimistic) view of the targets so pickers show current values
  const like = (i: ListIssue): IssueLike => ({ ...i, assigneeType: i.assigneeType ?? null, assigneeId: i.assigneeId ?? null });

  useEffect(() => {
    if (cursor > flat.length - 1) setCursor(Math.max(0, flat.length - 1));
  }, [flat.length, cursor]);

  // peek follows the cursor (Linear-style): arrows in an open peek move through the list
  useEffect(() => {
    if (peek.key && cur && cur.key !== peek.key) peek.open(cur.key);
  }, [cur, peek]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  // remembered scroll per view
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    try {
      const y = Number(sessionStorage.getItem(`${viewKey}:scroll`));
      if (y) el.scrollTop = y;
    } catch { /* ignore */ }
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        try { sessionStorage.setItem(`${viewKey}:scroll`, String(el.scrollTop)); } catch { /* ignore */ }
      }, 150);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(t); el.removeEventListener("scroll", onScroll); };
  }, [viewKey]);

  const anchorEl = useCallback((): HTMLElement => {
    return (listRef.current?.querySelector<HTMLElement>('[data-cursor="true"] [data-title-link]') ?? listRef.current)!;
  }, []);

  const toggle = useCallback((key: string, idx: number, range: boolean) => {
    setSelected((s) => {
      const n = new Set(s);
      if (range) {
        const [a, b] = [Math.min(anchor, idx), Math.max(anchor, idx)];
        for (let i = a; i <= b; i++) n.add(flat[i]!.key);
      } else if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });
    setAnchor(idx);
  }, [anchor, flat]);

  const act = useCallback((id: string) => {
    const t = targets.map(like);
    if (!t.length) return;
    const a = anchorEl();
    if (id === "state") editors.pickState(a, t);
    else if (id === "priority") editors.pickPriority(a, t);
    else if (id === "assignee") editors.pickAssignee(a, t);
    else if (id === "project") editors.pickProject(a, t);
    else if (id === "cycle") editors.pickCycle(a, t);
    else if (id === "labels") editors.pickLabels(a, t);
    else if (id === "peek" && cur) peek.toggle(cur.key);
    else if (id === "select" && cur) toggle(cur.key, cursor, false);
    else if (id === "open" && cur) router.push(`/issues/${cur.key}`);
    else if (id === "menu") document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }));
    else if (id === "edit" && cur) setEditing(cur.key);
    else if (id === "accept") editors.run(t, { state: "backlog" }, `${t.length === 1 ? t[0]!.key : `${t.length} issues`} accepted to Backlog`);
    else if (id === "accept-todo") editors.run(t, { state: "todo" }, `${t.length === 1 ? t[0]!.key : `${t.length} issues`} accepted to Todo`);
    else if (id === "decline") editors.run(t, { state: "canceled" }, `${t.length === 1 ? t[0]!.key : `${t.length} issues`} declined`);
    else if (id === "duplicate") editors.run(t, { state: "duplicate" }, `${t.length === 1 ? t[0]!.key : `${t.length} issues`} marked duplicate`);
  }, [targets, anchorEl, editors, cur, peek, router, toggle, cursor]);

  useRegisterActions(
    `list:${mode}`,
    [
      { id: "state", label: "Set state", group: "Issue", keys: "s" },
      { id: "priority", label: "Set priority", group: "Issue", keys: "p" },
      { id: "assignee", label: "Assign to", group: "Issue", keys: "a" },
      { id: "labels", label: "Set labels", group: "Issue", keys: "l" },
      { id: "project", label: "Set project", group: "Issue" },
      { id: "cycle", label: "Set cycle", group: "Issue" },
      { id: "edit", label: "Edit title", group: "Issue", keys: "e" },
      { id: "peek", label: "Peek issue", group: "Issue", keys: "Space" },
      { id: "select", label: "Select issue", group: "Issue", keys: "x" },
      { id: "open", label: "Open issue", group: "Issue", keys: "Enter" },
      { id: "menu", label: "Actions menu for this issue", group: "Issue", keys: "." },
      ...(mode === "triage"
        ? [
            { id: "accept", label: "Accept to Backlog", group: "Triage", keys: "a" },
            { id: "accept-todo", label: "Accept to Todo", group: "Triage", keys: "m" },
            { id: "decline", label: "Decline", group: "Triage", keys: "d" },
            { id: "duplicate", label: "Mark duplicate", group: "Triage", keys: "u" },
          ]
        : []),
    ],
    (id) => setTimeout(() => act(id), 0),
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const k = e.key;
      const last = flat.length - 1;
      const move = (to: number, extend: boolean) => {
        const next = Math.max(0, Math.min(to, last));
        e.preventDefault();
        setCursor(next);
        if (extend) {
          setSelected((s) => new Set([...s, flat[cursor]!.key, flat[next]!.key]));
        }
      };
      if (k === "j" || k === "ArrowDown" || k === "J") return move(cursor + 1, e.shiftKey);
      if (k === "k" || k === "ArrowUp" || k === "K") return move(cursor - 1, e.shiftKey);
      if (k === ".") { e.preventDefault(); document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true })); return; }
      if (k === "Home") return move(0, false);
      if (k === "End") return move(last, false);
      if (k === "Escape") {
        if (peek.key) peek.close();
        else if (selected.size) setSelected(new Set());
        return;
      }
      const map: Record<string, string> = {
        x: "select", " ": "peek", Enter: "open", s: "state", p: "priority", e: "edit", l: "labels",
        ...(mode === "triage" ? { a: "accept", m: "accept-todo", d: "decline", u: "duplicate" } : { a: "assignee" }),
      };
      const id = map[k];
      if (id) {
        // Enter on a focused link/button keeps its native behaviour
        if (k === "Enter" && e.target instanceof HTMLElement && ["A", "BUTTON"].includes(e.target.tagName)) return;
        if (k === " " && e.target instanceof HTMLElement && e.target.tagName === "BUTTON") return;
        e.preventDefault();
        act(id);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [flat, cursor, act, mode, peek, selected]);

  async function loadMore() {
    if (!more) return;
    const q = `${apiQuery(filters, meta.userId)}&cursor=${encodeURIComponent(more)}`;
    const res = await fetch(`/api/issues?${q}`, { cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { issues: ListIssue[]; nextCursor: string | null };
    setExtra((e) => [...e, ...body.issues]);
    setMore(body.nextCursor);
  }

  const rowH = DENSITY[density] ?? 36;
  let idx = 0;
  const renderRow = (issue: ListIssue) => {
    const i = idx++;
    return (
      <Row
        key={issue.key}
        issue={issue}
        index={i}
        isCursor={i === cursor}
        isSelected={selected.has(issue.key)}
        anySelected={selected.size > 0}
        editing={editing === issue.key}
        onEditDone={() => setEditing(null)}
        onCursor={() => setCursor(i)}
        onToggle={(range) => toggle(issue.key, i, range)}
        names={names}
        editors={editors}
        peekOpen={peek.key === issue.key}
        mode={mode}
        onPeek={() => { setCursor(i); peek.toggle(issue.key); }}
      />
    );
  };

  if (flat.length === 0) {
    // §16 empty flavors: filtered-empty offers a one-click clear; a truly empty
    // workspace gets the first-run hint instead.
    const filtered = FILTER_PARAMS.some((k) => search.get(k) !== null);
    return (
      <div className="flex flex-1 flex-col items-center justify-center">
        {filtered ? (
          <EmptyState
            flavor="filtered"
            title="No issues match these filters"
            reason="Widen or clear a filter to see more."
            action={
              <Button
                onClick={() => {
                  const q = new URLSearchParams(search.toString());
                  for (const k of FILTER_PARAMS) q.delete(k);
                  router.replace(q.size ? `${pathname}?${q}` : pathname);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState title="No issues yet" reason={<>Press <Kbd>c</Kbd> to create the first one.</>} />
        )}
        {emptyAction}
      </div>
    );
  }

  const setGroup = (g: string | null) => {
    const q = new URLSearchParams(search.toString());
    if (!g || g === "none") q.delete("group");
    else q.set("group", g);
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  };

  const boardCols: IssueState[] = useMemo(() => {
    const base: IssueState[] = ["triage", "backlog", "todo", "in_progress", "in_review", "done"];
    const present = new Set(flat.map((i) => overrides[i.key]?.state ?? i.state));
    if (present.has("canceled")) base.push("canceled");
    if (present.has("duplicate")) base.push("duplicate");
    return base;
  }, [flat, overrides]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" style={{ ["--row-h" as string]: `${rowH}px` }}>
      {mode === "list" && !fixedGroups && (
        <div className="flex flex-wrap items-center gap-2 border-b border-lining-faint bg-surface-1 px-4 py-1.5">
          <div className="flex items-center gap-1" role="group" aria-label="View layout">
            <Button
              size="sm"
              variant={layout === "list" ? "primary" : "ghost"}
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
            >
              List
            </Button>
            <Button
              size="sm"
              variant={layout === "board" ? "primary" : "ghost"}
              aria-pressed={layout === "board"}
              onClick={() => setLayout("board")}
            >
              Board
            </Button>
          </div>
          {layout === "list" && (
            <div className="ml-auto flex flex-wrap items-center gap-1" role="group" aria-label="Group issues">
              <span className="mr-1 font-mono text-micro uppercase tracking-wider text-ink-subtle">Group</span>
              {(["none", "state", "priority", "project", "assignee"] as const).map((g) => {
                const active = (filters.group ?? "none") === g;
                const label = g === "none" ? "None" : g === "state" ? "Status" : g[0]!.toUpperCase() + g.slice(1);
                return (
                  <Button
                    key={g}
                    size="sm"
                    variant={active ? "primary" : "ghost"}
                    aria-pressed={active}
                    onClick={() => setGroup(g === "none" ? null : g)}
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      )}
      <NewPill count={live.count} down={live.down} onShow={() => { live.reset(); router.refresh(); }} />
      {layout === "board" && mode === "list" ? (
        <div ref={listRef} className="scroll-quiet flex min-h-0 flex-1 gap-3 overflow-x-auto p-4" data-issue-board>
          {boardCols.map((col) => {
            const colIssues = flat.filter((i) => (overrides[i.key]?.state ?? i.state) === col);
            return (
              <section
                key={col}
                aria-label={STATE_LABEL[col]}
                className="flex w-72 shrink-0 flex-col rounded-md border border-lining-faint bg-surface-1"
              >
                <header className="flex h-9 shrink-0 items-center gap-2 border-b border-lining-faint px-3">
                  <StateGlyph state={col} labelled={false} />
                  <h2 className="text-xs font-semibold text-ink">{STATE_LABEL[col]}</h2>
                  <span className="ml-auto font-mono text-micro tabular-nums text-ink-subtle">{colIssues.length}</span>
                </header>
                <div className="scroll-quiet flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
                  {colIssues.length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-ink-subtle">Empty</p>
                  ) : (
                    colIssues.map((issue) => {
                      const m = { ...issue, ...overrides[issue.key] };
                      const project = meta.projects.find((p) => p.id === m.projectId);
                      const assignee = names.assignee(m.assigneeType, m.assigneeId);
                      return (
                        <article
                          key={issue.key}
                          className="flex flex-col gap-1.5 rounded-sm border border-lining bg-canvas p-2.5 transition-colors hover:bg-surface-2"
                        >
                          <div className="flex items-center gap-1.5">
                            <PriorityGlyph priority={m.priority} size={12} />
                            <span className="font-mono text-micro text-ink-subtle">{issue.key}</span>
                            {project && (
                              <span className="ml-auto flex shrink-0 items-center" title={project.name}>
                                <ProjectIcon name={project.name} iconUrl={project.iconUrl} size={14} />
                              </span>
                            )}
                          </div>
                          <Link
                            href={`/issues/${issue.key}`}
                            className="line-clamp-2 text-body font-medium text-ink hover:underline"
                          >
                            {m.title}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            {issue.blocked && <BlockedBadge />}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => peek.toggle(issue.key)}
                              aria-label={`Peek ${issue.key}`}
                              className="px-1.5 text-micro text-ink-subtle"
                            >
                              Peek
                            </Button>
                            <span className="ml-auto">
                              <Assignee type={m.assigneeType} name={assignee} size={18} />
                            </span>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
      <div ref={listRef} className="scroll-quiet min-h-0 flex-1 overflow-y-auto" data-issue-list>
        {groups
          ? groups.map((g) => (
              <section key={g.key} aria-label={g.label}>
                <div className="sticky top-0 z-[1] flex h-7 items-center gap-2 border-b border-lining-faint bg-surface-1 px-4 text-xs font-medium text-ink-muted">
                  {g.label}<span className="tabular-nums text-ink-subtle">{g.issues.length}</span>
                </div>
                <div role="list" aria-label={g.label}>{g.issues.map(renderRow)}</div>
              </section>
            ))
          : <div role="list" aria-label="Issues">{flat.map(renderRow)}</div>}
        {more && (
          <div className="flex justify-center p-3">
            <Button onClick={() => void loadMore()}>Load more issues</Button>
          </div>
        )}
      </div>
      )}
      {selected.size > 0 && (
        <div role="toolbar" aria-label="Bulk actions" className="absolute inset-x-0 bottom-10 z-10 flex justify-center px-2">
          <div className="flex items-center gap-1 rounded-md border border-lining-strong bg-surface-2 p-1 max-sm:flex-wrap">
            <span className="px-2 text-body font-medium tabular-nums text-ink">{selected.size} selected</span>
            {[["State", "state"], ["Priority", "priority"], ["Assignee", "assignee"], ["Labels", "labels"], ["Project", "project"]].map(([l, id]) => (
              <Button key={id} size="sm" variant="ghost" onClick={(e) => { const t = flat.filter((x) => selected.has(x.key)).map(like); const a = e.currentTarget; if (id === "state") editors.pickState(a, t); else if (id === "priority") editors.pickPriority(a, t); else if (id === "assignee") editors.pickAssignee(a, t); else if (id === "labels") editors.pickLabels(a, t); else editors.pickProject(a, t); }}>{l}</Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} kbd="Esc">Clear</Button>
          </div>
        </div>
      )}
      <footer className="flex h-8 shrink-0 items-center gap-4 overflow-hidden border-t border-lining-faint px-4 text-micro text-ink-subtle max-sm:hidden">
        <span><Kbd>j</Kbd> <Kbd>k</Kbd> move</span>
        <span><Kbd>x</Kbd> select</span>
        <span><Kbd>Space</Kbd> peek</span>
        <span><Kbd>s</Kbd> state</span>
        <span><Kbd>p</Kbd> priority</span>
        {mode === "triage" ? (<><span className="text-ink-muted"><Kbd>a</Kbd> accept</span><span><Kbd>m</Kbd> to todo</span><span><Kbd>d</Kbd> decline</span></>) : <span><Kbd>a</Kbd> assign</span>}
        <span><Kbd>c</Kbd> create</span>
        <span className="ml-auto"><Kbd>?</Kbd> all shortcuts</span>
      </footer>
    </div>
  );
}

function Row({
  issue, index, isCursor, isSelected, anySelected, editing, onEditDone, onCursor, onToggle, names, editors, peekOpen, onPeek, mode,
}: {
  mode: Mode;
  issue: ListIssue; index: number; isCursor: boolean; isSelected: boolean; anySelected: boolean; editing: boolean;
  onEditDone: () => void; onCursor: () => void; onToggle: (range: boolean) => void;
  names: ReturnType<typeof useNames>; editors: ReturnType<typeof useIssueEditors>; peekOpen: boolean; onPeek: () => void;
}) {
  const m = useMerged(issue);
  const project = useMeta().projects.find((p) => p.id === m.projectId);
  const like: IssueLike = { ...m, assigneeType: m.assigneeType ?? null, assigneeId: m.assigneeId ?? null };
  const assignee = names.assignee(m.assigneeType, m.assigneeId);
  const agentFiled = m.creatorType === "agent";
  const tab = isCursor ? 0 : -1;
  const ctl = "flex h-6 w-6 shrink-0 items-center justify-center rounded-xs outline-none hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent max-sm:h-8 max-sm:w-8";
  return (
    <div
      role="listitem"
      data-issue-row
      data-index={index}
      data-cursor={isCursor}
      data-key={issue.key}
      onMouseMove={onCursor}
      style={{ height: "var(--row-h)", contentVisibility: "auto", containIntrinsicSize: "auto 36px" }}
      className={`group flex items-center max-sm:!h-auto max-sm:min-h-[52px] max-sm:py-1 gap-1.5 border-b border-lining-faint border-l-2 pl-2 pr-3 text-body ${isSelected ? "border-l-accent bg-surface-2" : "border-l-transparent"} ${isCursor && !isSelected ? "bg-surface-2" : ""} ${peekOpen ? "bg-surface-3" : ""}`}
    >
      <Checkbox
        label={<span className="sr-only">Select {issue.key}</span>}
        checked={isSelected}
        tabIndex={tab}
        onChange={(e) => onToggle(Boolean((e.nativeEvent as MouseEvent).shiftKey))}
        className={`shrink-0 ${!(isSelected || anySelected) ? "max-sm:hidden" : ""} ${isSelected || anySelected || isCursor ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover:opacity-100"}`}
      />
      <button type="button" data-sl-control="row-glyph" tabIndex={tab} className={ctl} onClick={(e) => editors.pickPriority(e.currentTarget, [like])} aria-label={`Priority ${PRIORITY_LABEL[m.priority]}, change`}>
        <PriorityGlyph priority={m.priority} />
      </button>
      <span className="hidden w-[68px] shrink-0 font-mono text-xs text-ink-subtle sm:inline">{issue.key}</span>
      <button type="button" data-sl-control="row-glyph" tabIndex={tab} className={ctl} onClick={(e) => editors.pickState(e.currentTarget, [like])} aria-label={`State ${STATE_LABEL[m.state]}, change`}>
        <StateGlyph state={m.state} labelled={false} />
      </button>
      {project && <span title={`Project: ${project.name}`} className="flex shrink-0 items-center"><ProjectIcon name={project.name} iconUrl={project.iconUrl} /></span>}
      {editing ? (
        <div className="min-w-0 flex-1">
          <Input
            autoFocus defaultValue={m.title} label={`Title of ${issue.key}`} labelHidden size="sm"
            onBlur={onEditDone}
            onKeyDown={(e) => {
              if (e.key === "Enter") { const v = e.currentTarget.value.trim(); if (v && v !== m.title) editors.setTitle(like, v); onEditDone(); }
              else if (e.key === "Escape") { e.stopPropagation(); onEditDone(); }
            }}
          />
        </div>
      ) : (
        <Link href={`/issues/${issue.key}`} data-title-link tabIndex={tab} title={m.title} className="min-w-0 flex-1 truncate text-ink max-sm:whitespace-normal max-sm:[display:-webkit-box] max-sm:[-webkit-box-orient:vertical] max-sm:[-webkit-line-clamp:2]">
          <span className="font-mono text-xs text-ink-subtle sm:hidden">{issue.key} </span>{m.title}
        </Link>
      )}
      {issue.blocked && <BlockedBadge />}
      {mode === "triage" && issue.source && <span className="hidden shrink-0 rounded-full border border-lining px-2 text-micro text-ink-muted sm:inline">{issue.source}</span>}
      {mode === "triage" && (issue.occurrenceCount ?? 1) > 1 && (
        <span title={`${issue.occurrenceCount} occurrences grouped by fingerprint`} className="hidden shrink-0 font-mono text-micro text-ink-subtle sm:inline">×{issue.occurrenceCount}</span>
      )}
      {mode === "triage" && issue.triageSuggestion && (
        <span
          title={`Model triage suggests ${issue.triageSuggestion.action} — ${issue.triageSuggestion.reason}`}
          className={`hidden shrink-0 rounded-full border border-lining px-1.5 text-micro sm:inline ${issue.triageSuggestion.action === "accept" ? "text-accent" : "text-ink-subtle"}`}
        >
          {issue.triageSuggestion.action}
        </span>
      )}
      {agentFiled && <span title={`Filed by ${names.actor("agent", issue.creatorId)}`}><Glint size={12} label={`Filed by agent ${names.actor("agent", issue.creatorId)}`} /></span>}
      <button type="button" data-sl-control="row-glyph" tabIndex={tab} onClick={onPeek} aria-label={`Peek ${issue.key}`} aria-pressed={peekOpen} className={`${ctl} text-ink-subtle opacity-0 focus-visible:opacity-100 group-hover:opacity-100 max-sm:hidden`}>
        <IconPeek size={14} aria-hidden />
      </button>
      <button type="button" data-sl-control="row-glyph" tabIndex={tab} className={ctl} onClick={(e) => editors.pickAssignee(e.currentTarget, [like])} aria-label={`Assignee ${assignee ?? "none"}, change`}>
        <Assignee type={m.assigneeType} name={assignee} />
      </button>
      <time className="hidden w-9 shrink-0 text-right text-xs tabular-nums text-ink-subtle md:inline" dateTime={issue.updatedAt} title={issue.updatedAt ? new Date(issue.updatedAt).toLocaleString() : undefined} suppressHydrationWarning>
        {issue.updatedAt ? relTime(issue.updatedAt) : ""}
      </time>
    </div>
  );
}
