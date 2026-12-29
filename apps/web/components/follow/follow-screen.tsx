"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { FollowCi, FollowCore, FollowVersions } from "@tallyline/types";
import { Button, ButtonLink, EmptyState, ErrorState, Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";
import { useRegisterActions } from "@/components/app/actions";
import {
  clockTime,
  githubUrlFor,
  newlyPinned,
  parseSel,
  projectIssueKeys,
  readSelection,
  REFETCH_DEBOUNCE_MS,
  resolveDetail,
  selKey,
  selQuery,
  stepPanel,
  stepRow,
  touchesProject,
  type Sel,
} from "@/lib/follow";
import { PhasePanel } from "./phase-panel";
import { Panel, PanelEmpty, type PanelId, type RowNav } from "./panel";
import { PlansPanel } from "./plans-panel";
import { PrDetail } from "./pr-detail";
import { PrsPanel } from "./prs-panel";
import { ProjectSummary } from "./project-summary";
import { ProjectTabs } from "./project-tabs";
import { RunDetail } from "./run-detail";
import { NeedsInput, RunsPanel } from "./runs-panel";
import { useRunStream } from "./run-stream";
import { StreamStatus } from "./stream-status";
import { UnitDetail } from "./unit-detail";
import { usePanelData } from "./use-panel";
import { VersionsPanel } from "./versions-panel";

import { isTypingTarget } from "@/lib/typing-target";
// The Follow screen (DESIGN.md, The Follow Screen; KTD17): one master-detail layout. The master
// column holds the panels, each loaded from its own BFF route; the detail pane shows the selection,
// which lives in the URL as ?sel= so every row is a link.

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;
const isCore = (x: unknown): x is FollowCore => isObject(x) && Array.isArray(x.plans) && Array.isArray(x.runs) && Array.isArray(x.pullRequests) && Array.isArray(x.milestones) && Array.isArray(x.repos);
const isCi = (x: unknown): x is FollowCi => isObject(x) && typeof x.state === "string" && Array.isArray(x.items);
const isVersions = (x: unknown): x is FollowVersions => isObject(x) && typeof x.state === "string" && Array.isArray(x.items);

const NARROW = "(max-width: 1023px)";
const rowSelector = (key: string) => `[data-follow-row="${key.replace(/["\\]/g, "\\$&")}"]`;


function DetailSkeleton() {
  return (
    <SkeletonRegion label="Loading the detail">
      <div className="mx-auto w-full max-w-[720px] px-4 py-4">
        <Skeleton width="10rem" />
        <Skeleton height="0.75rem" width="66%" className="mt-4" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="mt-3 flex gap-3 border-b border-lining-faint pb-3">
            <Skeleton width="3.5rem" />
            <Skeleton className="flex-1" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function FollowScreen({ projectId, projectName, canAdmin }: { projectId: string; projectName: string; canAdmin: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const stream = useRunStream();
  const { subscribe } = stream;
  const base = `/api/projects/${encodeURIComponent(projectId)}/follow`;
  const core = usePanelData<FollowCore>(base, isCore);
  const ci = usePanelData<FollowCi>(`${base}/ci`, isCi);
  const versions = usePanelData<FollowVersions>(`${base}/versions`, isVersions);

  const [now, setNow] = useState(() => Date.now());
  const [narrow, setNarrow] = useState(false);
  const [tabStops, setTabStops] = useState<Record<string, string>>({});
  const [answerToken, setAnswerToken] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const masterRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const lastRow = useRef<string | null>(null);
  const seenPinned = useRef<Set<string> | null>(null);
  const coreRef = useRef(core);
  coreRef.current = core;
  // stable per url; destructured so the stream effect does not depend on the whole feed
  const reloadCi = ci.reload;

  const { sel, rewrite } = readSelection(params);
  const selRef = useRef<Sel | null>(sel);
  selRef.current = sel;

  // ?run=<id> is the short form: rewrite it to ?sel=run:<id> on load
  useEffect(() => {
    if (rewrite) router.replace(`${pathname}${rewrite}`, { scroll: false });
  }, [rewrite, pathname, router]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const sync = () => setNarrow(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const refreshAll = useCallback(() => {
    core.reload();
    ci.reload();
    versions.reload();
  }, [core, ci, versions]);
  const refreshAllRef = useRef(refreshAll);
  refreshAllRef.current = refreshAll;

  // a stream event for one of this project's issues refetches the core read and CI, debounced
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribe((e) => {
      if (!touchesProject(e, projectId, projectIssueKeys(coreRef.current.data))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        coreRef.current.reload();
        reloadCi();
      }, REFETCH_DEBOUNCE_MS);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [subscribe, projectId, reloadCi]);

  // a newly pinned run is announced once; the first read only records what is already pinned
  useEffect(() => {
    if (!core.data) return;
    if (seenPinned.current === null) {
      seenPinned.current = new Set(core.data.runs.filter((r) => r.status === "awaitingInput").map((r) => r.id));
      return;
    }
    const fresh = newlyPinned(seenPinned.current, core.data);
    for (const r of core.data.runs) if (r.status === "awaitingInput") seenPinned.current.add(r.id);
    if (fresh.length > 0) setAnnouncement(`${fresh.map((r) => r.issueKey).join(", ")} needs input`);
  }, [core.data]);

  // roving tabindex: forget a stop whose row left the screen
  useEffect(() => {
    setTabStops((cur) => {
      const kept = Object.fromEntries(Object.entries(cur).filter(([, k]) => masterRef.current?.querySelector(rowSelector(k))));
      return Object.keys(kept).length === Object.keys(cur).length ? cur : kept;
    });
  }, [core.data, ci.data]);

  const noRepo = (core.status === "ready" && (core.data?.repos.length ?? 0) === 0) || ci.data?.state === "no-repo" || versions.data?.state === "no-repo";

  const hrefFor = useCallback((s: Sel) => `${pathname}${selQuery(s)}`, [pathname]);
  const select = useCallback(
    (s: Sel, opts?: { answer?: boolean }) => {
      lastRow.current = selKey(s);
      if (opts?.answer) setAnswerToken((n) => n + 1);
      const href = `${pathname}${selQuery(s)}`;
      // a narrow layout pushes, so Back returns to the list; a docked pane just replaces
      if (window.matchMedia(NARROW).matches) router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [pathname, router],
  );
  const clearSelection = useCallback(() => {
    const key = selRef.current ? selKey(selRef.current) : lastRow.current;
    router.replace(pathname, { scroll: false });
    if (key) requestAnimationFrame(() => masterRef.current?.querySelector<HTMLElement>(rowSelector(key))?.focus());
  }, [pathname, router]);

  // below 1024 px the detail is a sheet: move focus into it, so Esc and Back work from the keyboard
  const selId = sel ? selKey(sel) : null;
  useEffect(() => {
    if (selId && narrow) backRef.current?.focus();
  }, [selId, narrow]);

  const resolved = core.data ? resolveDetail(core.data, sel) : null;
  const detail = resolved?.detail ?? null;
  const selectedKey = detail && detail.kind !== "summary" ? selKey(detail) : null;

  const nav: RowNav = useMemo(
    () => ({
      now,
      selectedKey,
      tabKey: (panel: PanelId, first: string | null) => tabStops[panel] ?? first,
      select,
      hrefFor,
    }),
    [now, selectedKey, tabStops, select, hrefFor],
  );

  // ── keyboard map ───────────────────────────────────────────────────────
  const rowEls = useCallback(() => [...(masterRef.current?.querySelectorAll<HTMLElement>("[data-follow-row]") ?? [])].filter((el) => el.getClientRects().length > 0), []);
  const focusRow = useCallback((key: string | null) => {
    if (!key) return;
    masterRef.current?.querySelector<HTMLElement>(rowSelector(key))?.focus();
  }, []);
  const currentKey = useCallback(() => {
    const el = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>("[data-follow-row]") : null;
    return el?.dataset.followRow ?? lastRow.current ?? (selRef.current ? selKey(selRef.current) : null);
  }, []);
  // closing a selection by any route (Esc, Back, the browser's own Back) puts focus back on its row
  const prevSel = useRef<string | null>(null);
  useEffect(() => {
    if (prevSel.current && !selId && lastRow.current) {
      const key = lastRow.current;
      requestAnimationFrame(() => focusRow(key));
    }
    prevSel.current = selId;
  }, [selId, focusRow]);
  const focusedRow = useCallback(
    () => (document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>("[data-follow-row]") : null),
    [],
  );
  const step = useCallback(
    (dir: 1 | -1) => {
      const els = rowEls();
      focusRow(stepRow(els.map((e) => e.dataset.followRow!), currentKey(), dir));
    },
    [rowEls, focusRow, currentKey],
  );
  const jumpPanel = useCallback(
    (dir: 1 | -1) => {
      const panels: { id: string; rows: string[] }[] = [];
      for (const el of rowEls()) {
        const id = el.dataset.followRowPanel!;
        const last = panels[panels.length - 1];
        if (last?.id === id) last.rows.push(el.dataset.followRow!);
        else panels.push({ id, rows: [el.dataset.followRow!] });
      }
      const active = document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>("[data-follow-row]")?.dataset.followRowPanel : undefined;
      focusRow(stepPanel(panels, active ?? null, dir));
    },
    [rowEls, focusRow],
  );
  const openOnGithub = useCallback(() => {
    const key = currentKey();
    const target = key ? parseSel(key) : selRef.current;
    const url = target && coreRef.current.data ? githubUrlFor(coreRef.current.data, target) : null;
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  }, [currentKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const inMaster = masterRef.current?.contains(document.activeElement) ?? false;
      const inDetail = document.querySelector("[data-follow-detail-pane]")?.contains(document.activeElement) ?? false;
      if (e.key === "Escape") {
        // Esc closes a sheet or clears the selection, from the master column or the detail pane
        if (!selRef.current || document.querySelector("[role=dialog]")) return;
        // Esc in a field with a draft only leaves the field: the reply is not thrown away
        const field = e.target;
        if ((field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) && field.value !== "") {
          e.preventDefault();
          field.blur();
          return;
        }
        e.preventDefault();
        clearSelection();
        return;
      }
      if (isTypingTarget(e.target) || inDetail || document.querySelector("[role=dialog]")) return;
      const arrows = e.key === "ArrowDown" || e.key === "ArrowUp";
      if (arrows && !inMaster) return;
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        step(1);
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        jumpPanel(1);
      } else if (e.key === "[") {
        e.preventDefault();
        jumpPanel(-1);
      } else if (e.key === "o") {
        e.preventDefault();
        openOnGithub();
      } else if (e.key === "r") {
        e.preventDefault();
        refreshAllRef.current();
      }
    };
    // capture, so a Follow key that is handled stops the shell's own listener for the same key
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [step, jumpPanel, openOnGithub, clearSelection]);

  // a stream that reconnects may have missed events: read everything again
  const lastStreamState = useRef(stream.state);
  useEffect(() => {
    if (lastStreamState.current === "reconnecting" && stream.state === "live") refreshAllRef.current();
    lastStreamState.current = stream.state;
  }, [stream.state]);

  useRegisterActions(
    "follow",
    [
      { id: "next", label: "Follow: next row", group: "Follow", keys: "j" },
      { id: "prev", label: "Follow: previous row", group: "Follow", keys: "k" },
      { id: "next-panel", label: "Follow: next panel", group: "Follow", keys: "]" },
      { id: "prev-panel", label: "Follow: previous panel", group: "Follow", keys: "[" },
      { id: "open", label: "Follow: open the row in the detail pane", group: "Follow", keys: "enter" },
      { id: "clear", label: "Follow: clear the selection", group: "Follow", keys: "esc" },
      { id: "github", label: "Follow: open on GitHub", group: "Follow", keys: "o" },
      { id: "refresh", label: "Follow: refetch now", group: "Follow", keys: "r" },
      { id: "send", label: "Follow: send the answer", group: "Follow", keys: "cmd+enter" },
    ],
    (id) => {
      if (id === "next") step(1);
      else if (id === "prev") step(-1);
      else if (id === "next-panel") jumpPanel(1);
      else if (id === "prev-panel") jumpPanel(-1);
      else if (id === "open") focusedRow()?.click();
      else if (id === "clear") clearSelection();
      else if (id === "github") openOnGithub();
      else if (id === "refresh") refreshAll();
      else if (id === "send") document.querySelector<HTMLTextAreaElement>("[data-follow-detail-pane] textarea")?.focus();
    },
  );

  // ── detail pane ────────────────────────────────────────────────────────
  let detailBody: React.ReactNode;
  if (core.status === "loading") detailBody = <DetailSkeleton />;
  else if (!core.data || !detail) {
    detailBody = (
      <div className="mx-auto w-full max-w-[720px] px-4 py-4">
        <EmptyState compact title="Nothing to show yet" reason="The detail appears once the project loads. Use Retry on a panel to try again." />
      </div>
    );
  } else if (detail.kind === "run") {
    const run = core.data.runs.find((r) => r.id === detail.id);
    detailBody = run ? <RunDetail key={run.id} run={run} now={now} answerToken={answerToken} onAnswered={core.reload} /> : null;
  } else if (detail.kind === "unit") {
    const plan = core.data.plans.find((p) => p.path === detail.planPath);
    const unit = plan?.units.find((u) => u.id === detail.unitId);
    detailBody = plan && unit ? <UnitDetail core={core.data} plan={plan} unit={unit} nav={nav} /> : null;
  } else if (detail.kind === "pr") {
    const pr = core.data.pullRequests.find((p) => p.repo === detail.repo && p.number === detail.number);
    detailBody = pr ? <PrDetail core={core.data} pr={pr} ci={ci} noRepo={noRepo} nav={nav} /> : null;
  } else {
    detailBody = <ProjectSummary core={core.data} versions={versions.data} />;
  }

  const repo = core.data?.repos[0]?.repo ?? null;
  const open = sel !== null;
  const detailLabel = detail && detail.kind !== "summary" ? (detail.kind === "run" ? "Run" : detail.kind === "unit" ? "Unit" : "Pull request") : "Project summary";

  return (
    <main className="flex min-h-0 flex-1 flex-col" onFocusCapture={(e) => {
      const row = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>("[data-follow-row]") : null;
      if (!row?.dataset.followRow) return;
      lastRow.current = row.dataset.followRow;
      const panel = row.dataset.followRowPanel;
      if (panel) setTabStops((cur) => (cur[panel] === row.dataset.followRow ? cur : { ...cur, [panel]: row.dataset.followRow! }));
    }}>
      <div className="sl-glass-chrome sticky top-0 z-20 shrink-0 border-b border-[var(--sl-gold-hairline)]">
        <div className="flex min-h-10 min-w-0 items-center gap-3 px-4">
          <h1 className="shrink-0 font-display text-headline font-semibold text-ink">{projectName}</h1>
          {repo ? (
            <span className="hidden min-w-0 truncate font-mono text-xs text-ink-subtle md:inline" title={repo}>
              {repo}
            </span>
          ) : null}
          <StreamStatus
            state={stream.state}
            fetchedAt={core.fetchedAt}
            now={now}
            busy={core.busy || ci.busy || versions.busy}
            onRefresh={refreshAll}
          />
        </div>
        <ProjectTabs projectId={projectId} current="follow" canAdmin={canAdmin} />
      </div>

      <div role="status" aria-live="polite" className="sr-only" data-follow-live>
        {announcement}
      </div>

      <div className="relative min-h-0 flex-1 lg:grid lg:grid-cols-[440px_minmax(0,1fr)]">
        <div
          ref={masterRef}
          data-follow-master
          inert={open && narrow ? true : undefined}
          className="h-full min-w-0 overflow-y-auto pb-6 scroll-quiet lg:border-r lg:border-lining-faint"
        >
          {core.staleAt && core.data ? (
            <div className="mx-4 mt-3">
              <ErrorState title="Couldn't refresh" reason={`Showing data from ${clockTime(core.staleAt)}.`} onRetry={core.reload} retrying={core.busy} />
            </div>
          ) : null}
          {resolved?.note ? (
            <p role="status" className="mx-4 mt-3 border border-lining px-3 py-2 text-body text-ink-muted" data-follow-note>
              {resolved.note}
            </p>
          ) : null}
          <NeedsInput core={core} nav={nav} />
          <RunsPanel core={core} nav={nav} projectId={projectId} />
          <PlansPanel core={core} nav={nav} />
          <PrsPanel core={core} ci={ci} nav={nav} noRepo={noRepo} />
          <PhasePanel core={core} projectId={projectId} />
          {noRepo ? (
            <Panel id="bind-repo" title="CI and versions">
              <PanelEmpty message="No repo is bound to this project." action={<ButtonLink variant="primary" href="/settings/integrations">Bind a repo</ButtonLink>} />
            </Panel>
          ) : (
            <VersionsPanel versions={versions} now={now} />
          )}
        </div>

        {open && narrow ? (
          <div
            role="button"
            aria-label="Close detail"
            tabIndex={-1}
            data-follow-scrim
            onClick={clearSelection}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                clearSelection();
              }
            }}
            className="absolute inset-0 z-30 bg-scrim focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent lg:hidden"
          />
        ) : null}
        <section
          aria-label={detailLabel}
          data-follow-detail-pane
          className={`min-w-0 overflow-y-auto scroll-quiet lg:static lg:block lg:h-full lg:w-auto lg:border-l lg:border-lining-faint lg:shadow-none ${
            open
              ? `absolute inset-y-0 right-0 z-40 block w-full sm:w-[min(100%,36rem)] lg:z-auto ${narrow ? "sl-glass-overlay" : "bg-canvas"}`
              : "hidden"
          }`}
        >
          <div className="sticky top-0 z-10 flex h-10 items-center gap-3 border-b border-[var(--sl-gold-hairline)] bg-surface-1 px-4 lg:hidden">
            <Button ref={backRef} variant="ghost" size="sm" onClick={clearSelection}>
              Back
            </Button>
            <span className="min-w-0 truncate text-xs text-ink-subtle">{detailLabel}</span>
          </div>
          {detailBody}
        </section>
      </div>
    </main>
  );
}
