"use client";

import { ISSUE_STATES, PRIORITIES } from "@tallyline/types";
import { Button, Input } from "@tallyline/silver-lining/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { activeFilterCount, filtersFromObject, filtersToObject, filtersToQuery, parseFilters, type Filters } from "@/lib/filters";
import { PRIORITY_LABEL, STATE_LABEL } from "@/lib/format";
import { useRegisterActions } from "./actions";
import { usePicker, type PickerOption } from "./picker";
import { useMeta } from "./providers";
import { useToast } from "./toast";
import { Kbd } from "./ui";
import { IconX } from "./icons";

const SOURCES = ["web", "github", "slack", "api", "voice"];
const DIMS = [
  ["state", "State"], ["priority", "Priority"], ["assignee", "Assignee"], ["label", "Label"],
  ["project", "Project"], ["cycle", "Cycle"], ["team", "Team"], ["source", "Source"],
] as const;
export type Dim = (typeof DIMS)[number][0];

const GROUPS = ["none", "state", "assignee", "priority", "project", "cycle"];
const SORTS = [["created", "Newest"], ["updated", "Recently updated"], ["priority", "Priority"]];
const DENSITIES = ["compact", "default", "comfortable"];

export function FilterBar({ title, count, hint, dims, display: showDisplay = true, layout: showLayout }: { title: string; count: number; hint?: string; dims?: Dim[]; display?: boolean; layout?: boolean }) {
  const layoutEnabled = showLayout ?? showDisplay;
  const meta = useMeta();
  const picker = usePicker();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const filters = useMemo(() => parseFilters(search), [search]);
  const layout: "list" | "board" = search.get("layout") === "board" ? "board" : "list";
  const [, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState(filters.q ?? "");
  const searchRef = useRef<HTMLInputElement>(null);
  const filterBtn = useRef<HTMLButtonElement>(null);
  const displayBtn = useRef<HTMLButtonElement>(null);

  const go = (next: Partial<Filters>) => {
    const merged = { ...filters, ...next };
    const qs = new URLSearchParams(filtersToQuery(merged));
    if (layout === "board") qs.set("layout", "board");
    startTransition(() => router.replace(`${pathname}${qs.size ? `?${qs.toString()}` : ""}`, { scroll: false }));
  };

  const setLayout = (next: "list" | "board") => {
    const qs = new URLSearchParams(search.toString());
    if (next === "board") qs.set("layout", "board");
    else qs.delete("layout");
    startTransition(() => router.replace(`${pathname}${qs.size ? `?${qs.toString()}` : ""}`, { scroll: false }));
  };

  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => setQ(filters.q ?? ""), [filters.q]);
  useEffect(() => {
    if (q === (filters.q ?? "")) return;
    const t = setTimeout(() => goRef.current({ q: q || null }), 250);
    return () => clearTimeout(t);
  }, [q, filters.q]);

  const valueOptions = (dim: Dim): PickerOption[] => {
    switch (dim) {
      case "state": return ISSUE_STATES.map((s) => ({ id: s, label: STATE_LABEL[s]!, checked: filters.state.includes(s) }));
      case "priority": return PRIORITIES.map((p) => ({ id: p, label: PRIORITY_LABEL[p]!, checked: filters.priority.includes(p) }));
      case "assignee": return [
        { id: "me", label: "Me" }, { id: "none", label: "Unassigned" }, { id: "agent", label: "Any agent" }, { id: "human", label: "Any human" },
        ...meta.members.map((m) => ({ id: m.userId, label: m.name })), ...meta.agents.map((a) => ({ id: a.id, label: a.name, hint: "agent" })),
      ];
      case "label": return meta.labels.map((l) => ({ id: l.id, label: l.name }));
      case "project": return meta.projects.map((p) => ({ id: p.id, label: p.name }));
      case "cycle": return meta.cycles.map((c) => ({ id: c.id, label: `${meta.teams.find((t) => t.id === c.teamId)?.key ?? ""} Cycle ${c.number}${c.name ? ` · ${c.name}` : ""}` }));
      case "team": return meta.teams.map((t) => ({ id: t.key, label: `${t.name} (${t.key})` }));
      case "source": return SOURCES.map((s) => ({ id: s, label: s }));
    }
  };

  const openValues = (anchor: HTMLElement, dim: Dim) => {
    const multi = dim === "state" || dim === "priority";
    const label = DIMS.find((d) => d[0] === dim)![1];
    if (multi) {
      let sel = new Set(filters[dim]);
      picker.open({
        anchor, title: `Filter by ${label.toLowerCase()}`, multi: true, options: valueOptions(dim),
        onSelect: (id) => {
          sel = new Set(sel);
          if (sel.has(id)) sel.delete(id); else sel.add(id);
          go({ [dim]: [...sel] } as Partial<Filters>);
        },
      });
    } else {
      picker.open({ anchor, title: `Filter by ${label.toLowerCase()}`, options: valueOptions(dim), onSelect: (id) => go({ [dim]: id } as Partial<Filters>) });
    }
  };

  const addFilter = (anchor: HTMLElement) =>
    picker.open({ anchor, title: "Add filter", options: DIMS.filter(([d]) => !dims || dims.includes(d)).map(([id, label]) => ({ id, label })), onSelect: (id) => setTimeout(() => openValues(anchor, id as Dim), 0) });
  const addFilterRef = useRef(addFilter);
  addFilterRef.current = addFilter;

  const display = (anchor: HTMLElement) =>
    picker.open({
      anchor, title: "Display options",
      options: [
        ...GROUPS.map((g) => ({ id: `group:${g}`, label: `Group by ${g === "none" ? "nothing" : g}`, checked: (filters.group ?? "none") === g })),
        ...SORTS.map(([id, l]) => ({ id: `sort:${id}`, label: `Sort: ${l}`, checked: (filters.sort ?? "created") === id })),
        ...DENSITIES.map((d) => ({ id: `density:${d}`, label: `Density: ${d}` })),
      ],
      onSelect: (id) => {
        const [kind, v] = id.split(":") as [string, string];
        if (kind === "group") go({ group: v === "none" ? null : v });
        else if (kind === "sort") go({ sort: v === "created" ? null : v });
        else {
          try { localStorage.setItem("tl:density", v); } catch { /* ignore */ }
          window.dispatchEvent(new CustomEvent("tl:density", { detail: v }));
        }
      },
    });

  useRegisterActions(
    "filters",
    [
      { id: "filter", label: "Add filter", group: "View", keys: "f" },
      { id: "search", label: "Search in this list", group: "View", keys: "/" },
      { id: "display", label: "Display options (group, sort, density)", group: "View" },
      { id: "clear", label: "Clear filters", group: "View" },
    ],
    (id) => {
      if (id === "filter" && filterBtn.current) addFilter(filterBtn.current);
      else if (id === "search") searchRef.current?.focus();
      else if (id === "display" && displayBtn.current) display(displayBtn.current);
      else if (id === "clear") go({ state: [], priority: [], assignee: null, label: null, project: null, cycle: null, team: null, source: null, q: null });
    },
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
      else if (e.key === "f" && filterBtn.current) { e.preventDefault(); addFilterRef.current(filterBtn.current); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const nameOf = (dim: Dim, id: string): string => {
    if (dim === "assignee") return ({ me: "Me", none: "Unassigned", agent: "Any agent", human: "Any human" } as Record<string, string>)[id] ?? valueOptions("assignee").find((o) => o.id === id)?.label ?? id;
    return valueOptions(dim).find((o) => o.id === id)?.label ?? id;
  };
  const pills = DIMS.filter(([d]) => !dims || dims.includes(d)).flatMap(([dim, label]) => {
    const v = filters[dim];
    const ids = Array.isArray(v) ? v : v ? [v] : [];
    return ids.length ? [{ dim, label, text: ids.map((i) => nameOf(dim, i)).join(", ") }] : [];
  });

  const matchingView = meta.views.find((v) => filtersToQuery(filtersFromObject(v.filters)) === filtersToQuery(filters));
  const dirty = activeFilterCount(filters) > 0 || !!filters.group || !!filters.sort;

  async function saveView(name: string) {
    const res = await fetch("/api/views", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, filters: filtersToObject(filters), shared: false }) });
    setSaving(false);
    if (!res.ok) return toast.push({ error: true, message: "View not saved: the server rejected it. Try a different name." });
    toast.push({ message: `View "${name}" saved to the sidebar` });
    router.refresh();
  }
  async function deleteView() {
    if (!matchingView) return;
    const v = matchingView;
    const res = await fetch(`/api/views/${v.id}`, { method: "DELETE" });
    if (!res.ok) return toast.push({ error: true, message: "View not deleted: only its owner can delete it." });
    router.refresh();
    toast.push({
      message: `View "${v.name}" deleted`,
      undo: async () => {
        await fetch("/api/views", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: v.name, filters: v.filters, shared: v.shared }) });
        router.refresh();
      },
    });
  }

  return (
    <div className="sl-glass-chrome sticky top-0 z-20 border-b border-[var(--sl-gold-hairline)]">
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5">
        <h1 className="font-display text-title font-semibold">{matchingView ? matchingView.name : title}</h1>
        <span className="text-xs tabular-nums text-ink-subtle">{count}{hint ? ` ${hint}` : ""}</span>
        {layoutEnabled && (
          <div
            className="inline-flex items-center gap-0.5 rounded-sm border border-[var(--sl-gold-hairline)] bg-surface-1 p-0.5"
            role="group"
            aria-label="View layout"
          >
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
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <div className="relative w-36 focus-within:w-52 max-sm:w-28">
            <Input
              ref={searchRef} label="Search issues" labelHidden value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" type="search"
              onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); searchRef.current?.blur(); } }}
            />
            <span className="pointer-events-none absolute right-2 top-1.5 max-sm:hidden"><Kbd>/</Kbd></span>
          </div>
          <Button ref={filterBtn} onClick={(e) => addFilter(e.currentTarget)} kbd="f">Filter</Button>
          {showDisplay && <Button ref={displayBtn} onClick={(e) => display(e.currentTarget)}>Display</Button>}
        </div>
      </div>
      {(pills.length > 0 || dirty) && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2" aria-label="Active filters" role="group">
          {pills.map((p) => (
            <span key={p.dim} className="inline-flex h-7 items-center rounded-sm border border-lining-strong text-xs text-ink-muted">
              <Button size="sm" variant="ghost" onClick={(e) => openValues(e.currentTarget, p.dim)} className="max-w-[16rem] text-xs" aria-label={`${p.label}: ${p.text}. Edit filter`}>
                <span className="truncate"><span className="text-ink-subtle">{p.label}</span> {p.text}</span>
              </Button>
              <Button size="sm" variant="ghost" onClick={() => go({ [p.dim]: Array.isArray(filters[p.dim]) ? [] : null } as Partial<Filters>)} aria-label={`Remove ${p.label} filter`}>
                <IconX size={10} aria-hidden />
              </Button>
            </span>
          ))}
          {saving ? (
            <form onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get("name"); if (typeof v === "string" && v.trim()) void saveView(v.trim()); }} className="flex items-center gap-1">
              <div className="w-40">
                <Input name="name" autoFocus label="View name" labelHidden size="sm" placeholder="View name" maxLength={120} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setSaving(false); } }} />
              </div>
              <Button type="submit" size="sm" variant="primary">Save view</Button>
            </form>
          ) : matchingView ? (
            <Button size="sm" variant="ghost" onClick={() => void deleteView()}>Delete view</Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setSaving(true)}>Save as view</Button>
          )}
          {activeFilterCount(filters) > 0 && (
            <Button size="sm" variant="ghost" onClick={() => go({ state: [], priority: [], assignee: null, label: null, project: null, cycle: null, team: null, source: null, q: null })}>Clear all</Button>
          )}
        </div>
      )}
    </div>
  );
}
