"use client";

import { EmptyState } from "@tallyline/silver-lining/react";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useActions } from "@/components/app/actions";
import { useMeta } from "@/components/app/providers";
import { Kbd, StateGlyph } from "@/components/app/ui";
import type { ListIssue } from "@/components/issue-list-client";
import { colonHint, runColonCommand } from "@/lib/colon-commands";
import { readRecent, recordRecent } from "@/lib/recent";

const ROW = "flex h-10 cursor-pointer items-center gap-3 border-l-2 border-l-transparent px-2 text-body text-ink-muted outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent aria-selected:border-l-accent aria-selected:bg-surface-2 aria-selected:text-ink";
const GROUP = "px-1 py-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-micro [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.12em] [&_[cmdk-group-heading]]:text-ink-subtle";

export function PaletteDialog({ workspace, initialQuery, onClose }: { workspace: string; initialQuery: string; onClose: () => void }) {
  const router = useRouter();
  const meta = useMeta();
  const actions = useActions();
  const open = true;
  const setOpen = useCallback((v: boolean) => { if (!v) onClose(); }, [onClose]);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<ListIssue[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  const colonMode = query.startsWith(":");

  useEffect(() => {
    setRecent(readRecent());
  }, []);

  useEffect(() => {
    if (!open || query.length < 2 || colonMode) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/issues/search?q=${encodeURIComponent(query)}`);
      if (res.ok) setResults(((await res.json()) as { issues?: ListIssue[] }).issues ?? []);
    }, 150);
    return () => clearTimeout(t);
  }, [open, query, colonMode]);

  const go = useCallback((path: string) => {
    setOpen(false);
    router.push(path);
  }, [router, setOpen]);

  const grouped = useMemo(() => {
    const m = new Map<string, typeof actions>();
    for (const a of actions) m.set(a.group, [...(m.get(a.group) ?? []), a]);
    const order = ["Issue", "Triage", "Create", "View", "Navigate", "Edit", "Help", "Account"];
    return [...m.entries()].sort((a, b) => (order.indexOf(a[0]) + 1 || 99) - (order.indexOf(b[0]) + 1 || 99));
  }, [actions]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  void meta;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-overlay pt-[12vh] max-sm:pt-[6vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
    >
      <Command
        data-palette
        className="sl-glass-overlay sl-bezel-deco relative w-full max-w-[640px] overflow-hidden rounded-md max-sm:mx-2"
        label="Command palette"
        aria-label="Command palette"
        role="dialog"
        aria-modal="true"
      >
        <div className="relative">
          {!colonMode && (
            <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-accent">:</span>
          )}
          <Command.Input
            autoFocus
            value={query}
            onValueChange={(v) => { setQuery(v); setStatus(null); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && colonMode) {
                e.preventDefault();
                const line = query.slice(1);
                if (!line.trim()) return;
                void runColonCommand(line).then((r) => {
                  if (r.navigate) go(r.navigate);
                  else { setStatus(r.message); if (r.ok) router.refresh(); }
                });
              }
            }}
            placeholder="Search issues or run a command"
            aria-label="Search issues or run a command"
            className={`h-12 w-full border-b border-[var(--sl-gold-hairline)] bg-transparent pr-4 text-sm text-ink placeholder:text-ink-subtle focus-visible:-outline-offset-2 ${colonMode ? "pl-4 font-mono" : "pl-8"}`}
          />
        </div>
        <Command.List className="scroll-quiet max-h-[min(420px,60vh)] overflow-y-auto p-1">
          {colonMode ? (
            <div className="px-3 py-4">
              <p className="font-mono text-xs text-ink-muted">{colonHint(query.slice(1))}</p>
              <p className="mt-1 text-micro text-ink-subtle"><Kbd>Enter</Kbd> run · <Kbd>Esc</Kbd> close{status && <span className="ml-2 text-accent">{status}</span>}</p>
            </div>
          ) : (
            <>
              <Command.Empty><EmptyState compact flavor="filtered" title="No matches" reason="Nothing matches. Try an issue key or a verb like “assign”." /></Command.Empty>
              {results.length > 0 && (
                <Command.Group heading="Issues" className={GROUP}>
                  {results.map((issue) => (
                    <Command.Item key={issue.key} value={`${issue.key} ${issue.title}`} onSelect={() => { recordRecent(issue.key); go(`/issues/${issue.key}`); }} className={ROW}>
                      <StateGlyph state={issue.state} labelled={false} />
                      <span className="w-[68px] shrink-0 font-mono text-xs text-ink-subtle">{issue.key}</span>
                      <span className="truncate">{issue.title}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {!query && recent.length > 0 && (
                <Command.Group heading="Recent" className={GROUP}>
                  {recent.map((k) => (
                    <Command.Item key={k} value={`recent ${k}`} onSelect={() => go(`/issues/${k}`)} className={ROW}>
                      <span className="font-mono text-xs text-ink-subtle">{k}</span><span className="text-ink-subtle">Recently opened</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {grouped.map(([group, list]) => (
                <Command.Group key={group} heading={group} className={GROUP}>
                  {list.map((a) => (
                    <Command.Item key={a.id} value={`${a.group} ${a.label}`} data-action={a.id} onSelect={() => { setOpen(false); setTimeout(a.run, 0); }} className={ROW}>
                      {a.label}
                      {a.keys && <span className="ml-auto flex gap-1">{a.keys.split(" ").map((k, i) => <Kbd key={i}>{k}</Kbd>)}</span>}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </>
          )}
        </Command.List>
        <div className="flex h-8 items-center justify-between border-t border-[var(--sl-gold-hairline)] px-3 font-mono text-micro text-ink-subtle">
          <span>{workspace} · <Kbd>:</Kbd> command mode</span>
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate · <Kbd>Enter</Kbd> run · <Kbd>Esc</Kbd> close</span>
        </div>
      </Command>
    </div>
  );
}
