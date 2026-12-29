"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Appearance } from "@tallyline/silver-lining";
import { Button, IconButton } from "@tallyline/silver-lining/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { allItems, buildSidebarNav, type NavItem } from "@/lib/sidebar-nav";
import { useRunStream } from "../follow/run-stream";
import { TallyMark } from "../tally-mark";
import { useRegisterActions } from "./actions";
import { NavIcon, railIconFor } from "./nav-icons";
// Side-effect import: puts the shared segment error body in the chunk group every app route loads,
// so the 30-odd per-route error.tsx files reuse one copy instead of each bundling their own.
import "./segment-error";
import { ProjectSwitcher } from "./project-switcher";
import { useMeta } from "./providers";
import { ThemeToggle } from "./theme-toggle";

const MIN_W = 200, MAX_W = 320, RAIL_W = 56;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // storage unavailable (private mode): the shell still works, just unremembered
  }
}

export function Shell({
  children,
  peek,
  appearance,
}: {
  children: ReactNode;
  peek: ReactNode;
  appearance: Appearance;
}) {
  const meta = useMeta();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const { counts: runCounts } = useRunStream();
  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState(232);
  const [drawer, setDrawer] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);

  // remembered per device, applied after mount so SSR and hydration agree
  useEffect(() => {
    setCollapsed(read("tl:sidebar:collapsed", false));
    setWidth(Math.min(MAX_W, Math.max(MIN_W, read("tl:sidebar:width", 232))));
  }, []);
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    drawerRef.current?.querySelector<HTMLElement>("a")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    // a press outside the drawer closes it; the scrim is decoration, not a control
    const onDown = (e: PointerEvent) => {
      const target = e.target;
      // Portaled menus render in document.body; they belong to the drawer, not outside it.
      if (target instanceof Element && target.closest("[data-shell-portal]")) return;
      if (!drawerRef.current?.contains(target as Node)) setDrawer(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [drawer]);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      write("tl:sidebar:collapsed", !c);
      return !c;
    });
  }, []);

  useRegisterActions(
    "shell",
    [
      { id: "sidebar", label: "Toggle sidebar", group: "View", keys: "[" },
      { id: "palette-help", label: "Show keyboard shortcuts", group: "Help", keys: "?" },
      ...(meta.role === "owner" || meta.role === "admin" ? [{ id: "settings", label: "Go to Settings", group: "Navigate", keys: "g ," }] : []),
      ...meta.projects.map((p) => ({ id: `project:${p.id}`, label: `Go to project: ${p.name}`, group: "Navigate" })),
    ],
    (id) => {
      if (id.startsWith("project:")) router.push(`/projects/${id.slice("project:".length)}`);
      else if (id === "sidebar") toggleCollapsed();
      else if (id === "palette-help") document.dispatchEvent(new KeyboardEvent("keydown", { key: "?" }));
      else if (id === "settings") router.push("/settings");
    },
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (e.defaultPrevented || e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      toggleCollapsed();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggleCollapsed]);

  const curQuery = search.toString();
  const sections = buildSidebarNav({
    role: meta.role,
    counts: meta.counts,
    projects: meta.projects,
    runCounts,
    views: meta.views,
    pathname,
    search: curQuery,
  });
  const currentLabel = allItems(sections).find((i) => i.current)?.label ?? "tallyline";
  const projectMatch = /^\/projects\/([^/]+)/.exec(pathname);

  // the phone drawer is always full width, whatever rail state a desktop saved
  const rail = collapsed && !drawer;
  const link = (it: NavItem) => (
    <li key={it.id}>
      <Link
        href={it.href}
        title={rail ? `${it.label}${it.hint ? ` (${it.hint})` : ""}` : undefined}
        aria-current={it.current ? "page" : undefined}
        className={`group relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-[480px]:h-11 ${it.current ? "bg-surface-2 font-medium text-ink" : "text-ink-muted hover:bg-surface-2 hover:text-ink"} ${rail ? "justify-center" : ""}`}
      >
        {it.current && <span aria-hidden className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-pill bg-accent" />}
        {rail ? (
          <>
            <NavIcon name={railIconFor(it.id)} />
            <span className="sr-only">{it.label}</span>
          </>
        ) : (
          <span className="truncate" {...(it.label.length > 24 ? { title: it.label } : {})}>{it.label}</span>
        )}
        {!rail && it.badges ? (
          <span className="ml-auto flex shrink-0 items-center gap-1">
            {it.badges.map((b) => (
              <span key={b.kind} className={`inline-flex items-center gap-1 text-micro font-medium tabular-nums ${b.kind === "waiting" ? "text-urgent" : "text-healthy"}`}>
                <span aria-hidden className="size-1.5 rounded-full bg-current" />
                {b.label}
              </span>
            ))}
          </span>
        ) : !rail && it.count ? (
          <span className="ml-auto rounded-xs bg-surface-3 px-1.5 font-mono text-micro tabular-nums text-ink-muted" aria-label={`${it.count} waiting`}>{it.count > 99 ? "99+" : it.count}</span>
        ) : !rail && it.hint ? (
          <kbd className="ml-auto hidden font-mono text-micro text-ink-subtle group-hover:inline">{it.hint}</kbd>
        ) : null}
        {rail && it.badges ? <span className="sr-only">{it.badges.map((b) => b.label).join(", ")}</span> : null}
        {rail && it.count ? <span className="sr-only">{it.count} waiting</span> : null}
      </Link>
    </li>
  );

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX, startW = width;
    const move = (ev: PointerEvent) => setWidth(Math.min(MAX_W, Math.max(MIN_W, startW + ev.clientX - startX)));
    const up = (ev: PointerEvent) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      write("tl:sidebar:width", Math.min(MAX_W, Math.max(MIN_W, startW + ev.clientX - startX)));
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  };

  const sidebar = (
    <aside
      ref={drawerRef}
      aria-label="Sidebar"
      style={{ width: rail ? RAIL_W : width }}
      className={`relative isolate flex shrink-0 flex-col border-r border-[var(--sl-gold-hairline)] bg-transparent lg:bg-surface-1 ${drawer ? "max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:!w-[272px]" : "max-lg:hidden"}`}
    >
      {drawer && <div aria-hidden className="sl-glass-chrome pointer-events-none absolute inset-0 -z-10 lg:hidden" />}
      <div className={`flex h-14 shrink-0 items-center gap-2.5 border-b border-lining-faint ${rail ? "justify-center" : "px-4"}`}>
        <TallyMark size={rail ? 16 : 18} />
        {!rail && (
          <>
            <span className="font-display text-headline font-semibold tracking-tight">tallyline</span>
            <span className="ml-auto truncate rounded-xs bg-surface-2 px-1.5 py-0.5 font-mono text-micro text-ink-subtle" title={`Workspace ${meta.workspace}`}>{meta.workspace}</span>
          </>
        )}
      </div>
      <div className={`px-2.5 pt-3 ${rail ? "flex justify-center" : ""}`}>
        <ProjectSwitcher projects={meta.projects} currentId={projectMatch?.[1] ?? null} rail={rail} onChoose={() => setDrawer(false)} />
      </div>
      <div className={`flex gap-1.5 px-2.5 pb-3 pt-2 ${rail ? "flex-col items-center" : ""}`}>
        {rail ? (
          <IconButton
            label="Search and commands"
            shortcut="⌘K"
            icon={<NavIcon name="search" />}
            onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}
          />
        ) : (
          <Button
            className="min-w-0 flex-1 justify-start"
            title="Search and commands"
            icon={<NavIcon name="search" />}
            kbd="⌘K"
            onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}
          >
            <span className="mr-auto">Search</span>
          </Button>
        )}
        <Button
          variant="primary"
          aria-label="New issue"
          title="New issue (c)"
          className="w-8 rounded-md px-0"
          icon={<NavIcon name="plus" />}
          onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "c" }))}
        />
      </div>
      <nav aria-label="Primary" className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {sections.map((sec, i) => {
          const hid = `nav-group-${sec.id}`;
          return (
            <div key={sec.id} role="group" aria-labelledby={hid}>
              {rail ? (
                <>
                  {i > 0 && <hr className="my-2 border-lining-faint" />}
                  <span id={hid} className="sr-only">{sec.label}</span>
                </>
              ) : (
                <p id={hid} className="px-2.5 pb-1.5 pt-5 font-mono text-micro font-medium uppercase tracking-[0.12em] text-ink-subtle first:pt-2">{sec.label}</p>
              )}
              <ul>{sec.items.map(link)}</ul>
              {!rail && sec.empty && <p className="px-2 py-1 text-xs text-ink-subtle">{sec.empty}</p>}
              {!rail && sec.more && (
                <Link href={sec.more.href} className="flex h-9 items-center px-2.5 text-xs text-ink-subtle hover:text-ink">{sec.more.label}</Link>
              )}
            </div>
          );
        })}
      </nav>
      <div className={`flex shrink-0 gap-1 border-t border-lining-faint p-2.5 ${rail ? "flex-col items-center" : "flex-col"}`}>
        {!rail && <p className="truncate px-1 pb-1 text-body font-medium text-ink-muted" title={meta.userName}>{meta.userName}</p>}
        <div className={`flex items-center gap-1 ${rail ? "flex-col" : ""}`}>
        <ThemeToggle initial={appearance} rail={rail} />
        <form action="/api/logout" method="post" className={rail ? "" : "ml-auto"}>
          <Button type="submit" variant="ghost" size="sm" className="px-2 text-ink-subtle">{rail ? "Out" : "Sign out"}</Button>
        </form>
        <span className="max-lg:hidden">
          <IconButton
            label={rail ? "Expand sidebar" : "Collapse sidebar"}
            shortcut="["
            icon={<span className={rail ? "rotate-180" : ""}><NavIcon name="collapse" /></span>}
            onClick={toggleCollapsed}
          />
        </span>
        </div>
      </div>
      {!rail && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={MIN_W}
          aria-valuemax={MAX_W}
          aria-valuenow={width}
          tabIndex={0}
          onPointerDown={startResize}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const w = Math.min(MAX_W, Math.max(MIN_W, width + (e.key === "ArrowRight" ? 16 : -16)));
            setWidth(w);
            write("tl:sidebar:width", w);
          }}
          className="absolute -right-1 top-0 hidden h-full w-2 cursor-col-resize hover:bg-accent/30 focus-visible:bg-accent/40 lg:block"
        />
      )}
    </aside>
  );

  return (
    <div className="flex h-dvh overflow-hidden">
      {drawer && <div className="fixed inset-0 z-40 bg-overlay lg:hidden" aria-hidden />}
      {sidebar}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sl-glass-chrome flex h-[calc(3rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-[var(--sl-gold-hairline)] px-2.5 pt-[env(safe-area-inset-top)] lg:hidden">
          <IconButton label="Open menu" icon={<NavIcon name="menu" size={16} />} onClick={() => setDrawer(true)} />
          <TallyMark size={16} />
          <span className="truncate font-display text-title font-semibold tracking-tight">{currentLabel}</span>
          <span className="ml-auto">
            <IconButton label="Search and commands" icon={<NavIcon name="search" size={16} />} onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))} />
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col max-sm:pb-[calc(3.5rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
      {peek}
      <nav aria-label="Quick actions" className="fixed inset-x-0 bottom-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-bottom))] items-stretch justify-around border-t border-[var(--sl-gold-hairline)] bg-surface-1 pb-[env(safe-area-inset-bottom)] sm:hidden">
        {[["/overview", "Following"], ["/my-issues", "My issues"], ["/board", "Board"], ["/review", "Review"]].map(([href, label]) => (
          <Link key={href} href={href!} aria-current={pathname.startsWith(href!) ? "page" : undefined} className={`relative flex min-w-14 flex-1 items-center justify-center text-body font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${pathname.startsWith(href!) ? "text-ink" : "text-ink-subtle"}`}>
            {pathname.startsWith(href!) && <span aria-hidden className="absolute inset-x-4 top-0 h-0.5 bg-accent" />}
            {label}
          </Link>
        ))}
        <Button variant="ghost" className="min-w-14 flex-1 self-center text-accent" onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "c" }))}>
          New
        </Button>
      </nav>
    </div>
  );
}
