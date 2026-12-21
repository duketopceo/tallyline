"use client";

import { Button, ButtonLink, Input, Select } from "@tallyline/silver-lining/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { RelativeTime } from "@/components/primitives";
import {
  activeCount,
  openCount,
  portfolioTotals,
  sortPortfolioProjects,
  type PortfolioProject,
  type PortfolioSort,
} from "@/lib/portfolio";
import { milestoneStatus } from "@/lib/roadmap-pulse";
import { useListCursor } from "@/lib/use-list-cursor";

const STATUS_LABEL: Record<string, string> = {
  backlog: "backlog",
  planned: "planned",
  started: "in progress",
  paused: "paused",
  completed: "completed",
  canceled: "canceled",
};

const MILESTONE_TONE: Record<string, string> = {
  done: "text-healthy",
  late: "text-urgent",
  soon: "text-attention",
  ahead: "text-ink-subtle",
  undated: "text-ink-subtle",
};

type MatrixFilter = "all" | "linked" | "active" | "unlinked" | "errors";

const RING_RADIUS = 7.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function ProgressRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = RING_CIRCUMFERENCE * (1 - clamped / 100);
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="shrink-0 -rotate-90"
    >
      <circle
        cx={10}
        cy={10}
        r={RING_RADIUS}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        className="text-surface-3"
      />
      {clamped > 0 && (
        <circle
          cx={10}
          cy={10}
          r={RING_RADIUS}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.25}
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="text-healthy"
        />
      )}
    </svg>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse items-start px-3.5 py-0.5 first:pl-0">
      <dt className="text-micro uppercase tracking-wider text-ink-subtle">{label}</dt>
      <dd className="font-mono text-title font-semibold tabular-nums leading-tight text-ink">{value}</dd>
    </div>
  );
}

// Live and waiting runs, as words: "2 waiting" leads, "3 live" follows, each hidden at zero.
function RunBadges({ live, waiting }: { live: number; waiting: number }) {
  if (live === 0 && waiting === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {waiting > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-lining bg-surface-2 px-1.5 text-micro font-medium tabular-nums text-urgent">
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {waiting} waiting
        </span>
      ) : null}
      {live > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-lining bg-surface-2 px-1.5 text-micro font-medium tabular-nums text-healthy">
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {live} live
        </span>
      ) : null}
    </span>
  );
}

// Compact Linear/Macro-style Portfolio table: circular progress rings, smart sorting,
// count-bearing filter pills, and zero empty boilerplate rows.
export function PortfolioOverview({ projects, now }: { projects: PortfolioProject[]; now: number }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MatrixFilter>("all");
  const [sortMode, setSortMode] = useState<PortfolioSort>("smart");

  const totals = useMemo(() => portfolioTotals(projects), [projects]);
  const linkedRepoCount = useMemo(() => new Set(projects.flatMap((p) => p.repos)).size, [projects]);

  const counts = useMemo(() => {
    let linked = 0;
    let active = 0;
    let unlinked = 0;
    let errors = 0;
    for (const p of projects) {
      if (p.repos.length > 0) linked += 1;
      else unlinked += 1;
      if (activeCount(p.counts) > 0 || p.liveRuns > 0 || p.waitingRuns > 0) active += 1;
      if (p.errors.openCount > 0) errors += 1;
    }
    return { all: projects.length, linked, active, unlinked, errors };
  }, [projects]);

  const filters = useMemo(() => {
    const items: { id: MatrixFilter; label: string }[] = [
      { id: "all", label: `All (${counts.all})` },
      { id: "linked", label: `Connected (${counts.linked})` },
      { id: "active", label: `Active (${counts.active})` },
      { id: "unlinked", label: `Needs repo (${counts.unlinked})` },
    ];
    if (totals.errors > 0) {
      items.push({ id: "errors", label: `Errors (${counts.errors})` });
    }
    return items;
  }, [counts, totals.errors]);

  const sorted = useMemo(() => sortPortfolioProjects(projects, sortMode), [projects, sortMode]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted.filter((p) => {
      if (filter === "active" && activeCount(p.counts) === 0 && p.liveRuns === 0 && p.waitingRuns === 0) return false;
      if (filter === "errors" && p.errors.openCount === 0) return false;
      if (filter === "linked" && p.repos.length === 0) return false;
      if (filter === "unlinked" && p.repos.length > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.repos.some((r) => r.toLowerCase().includes(q)) ||
        (STATUS_LABEL[p.status] ?? p.status).toLowerCase().includes(q)
      );
    });
  }, [sorted, query, filter]);

  const { itemRef, onKeyDown } = useListCursor<HTMLAnchorElement>(list.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-lining-faint bg-canvas px-4 py-1.5">
        <div className="flex items-center gap-2">
          <h1 className="text-title font-semibold">Portfolio</h1>
          <span className="text-xs tabular-nums text-ink-subtle">{totals.projects}</span>
        </div>
        <div
          className="inline-flex flex-wrap items-center gap-0.5 rounded-sm border border-lining-faint bg-surface-1 p-0.5"
          role="group"
          aria-label="Filter projects"
        >
          {filters.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={filter === f.id ? "primary" : "ghost"}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className="tabular-nums"
            >
              {f.label}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Select
            size="sm"
            label="Sort projects"
            labelHidden
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as PortfolioSort)}
          >
            <option value="smart">Sort: Connected &amp; active</option>
            <option value="progress">Sort: Progress</option>
            <option value="open">Sort: Open tickets</option>
            <option value="updated">Sort: Recently updated</option>
            <option value="name">Sort: Name (A–Z)</option>
          </Select>
          {counts.unlinked > 0 && (
            <ButtonLink href="/settings/integrations" size="sm">
              Attach repos
            </ButtonLink>
          )}
          <div className="w-full sm:w-48">
            <Input
              label="Filter projects or repos"
              labelHidden
              placeholder="Filter projects or repos…"
              size="sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <dl
          className="flex flex-wrap divide-x divide-lining-faint border-b border-lining-faint bg-surface-1 px-4 py-1.5"
          aria-label="Totals across all projects"
        >
          <Stat label="projects" value={totals.projects} />
          <Stat label="repos linked" value={linkedRepoCount} />
          <Stat label="open" value={totals.open} />
          <Stat label="in progress" value={totals.inProgress} />
          <Stat label="done" value={totals.done} />
          {totals.errors > 0 && <Stat label="errors" value={totals.errors} />}
        </dl>

        <div
          aria-hidden
          className="hidden border-b border-lining-faint bg-surface-1 px-4 py-1.5 font-mono text-micro uppercase tracking-wider text-ink-subtle md:flex md:items-center"
        >
          <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1.25fr)_minmax(0,0.55fr)] md:gap-x-4">
            <span>Project</span>
            <span>Progress</span>
            <span>Roadmap</span>
            <span className="text-right">Updated</span>
          </div>
          <span className="hidden w-36 shrink-0 lg:block" />
        </div>

        {list.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <p className="text-sm font-medium text-ink">No matching projects</p>
            <p className="text-xs text-ink-subtle">Clear the search or switch filter pills to see all repositories.</p>
            <Button
              size="sm"
              onClick={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col" onKeyDown={onKeyDown} aria-label="Projects">
            {list.map((p, idx) => {
              const open = openCount(p.counts);
              const active = activeCount(p.counts);
              const done = p.counts["done"] ?? 0;
              const nextMilestone = p.milestones.items.find((m) => !m.done) ?? null;
              const ms = nextMilestone ? milestoneStatus(nextMilestone, now) : null;
              const showStatus = p.status !== "started";
              const projectQ = encodeURIComponent(p.id);
              return (
                <li key={p.id} className="border-b border-lining-faint">
                  <div className="group flex items-center transition-colors duration-(--duration-fast) ease-standard hover:bg-surface-2 focus-within:bg-surface-2">
                    <Link
                      ref={itemRef(idx)}
                      href={`/projects/${projectQ}`}
                      aria-label={`${p.name}, ${p.progress.percent}% done, ${open} open tickets${p.waitingRuns > 0 ? `, ${p.waitingRuns} waiting` : ""}${p.liveRuns > 0 ? `, ${p.liveRuns} live` : ""}. Open project`}
                      className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-1.5 px-4 py-2.5 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent md:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,1.25fr)_minmax(0,0.55fr)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProgressRing percent={p.progress.percent} />
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate text-sm font-medium text-ink">{p.name}</span>
                            {showStatus && (
                              <span className="shrink-0 rounded-full border border-lining bg-surface-1 px-1.5 py-0 font-mono text-micro uppercase text-ink-subtle">
                                {STATUS_LABEL[p.status] ?? p.status}
                              </span>
                            )}
                            <RunBadges live={p.liveRuns} waiting={p.waitingRuns} />
                          </div>
                          <p className="truncate font-mono text-micro text-ink-subtle">
                            {p.repos.length === 0 ? "Unlinked" : p.repos.join(", ")}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-0">
                        {p.progress.total > 0 ? (
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0">
                            <span className="font-mono text-xs font-medium tabular-nums text-ink">
                              {p.progress.percent}%
                            </span>
                            <span className="truncate text-xs tabular-nums text-ink-subtle">
                              {open} open{active > 0 ? ` · ${active} active` : ""} · {done} done
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-ink-subtle">—</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        {p.milestones.total > 0 ? (
                          <div className="flex min-w-0 items-center gap-2 text-xs">
                            <span className="shrink-0 font-mono tabular-nums text-ink-muted">
                              {p.milestones.completed}/{p.milestones.total}
                            </span>
                            {nextMilestone && ms && (
                              <span className={`truncate ${MILESTONE_TONE[ms.tone]}`}>
                                {ms.tone === "late" ? "! late · " : ms.tone === "soon" ? "▲ soon · " : ""}
                                {nextMilestone.title}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-ink-subtle">—</span>
                        )}
                      </div>

                      <div className="flex min-w-0 items-center justify-start gap-2 md:justify-end">
                        {p.errors.openCount > 0 && (() => {
                          const isStaleError =
                            p.errors.stale || (p.errors.status !== null && p.errors.status !== "ok");
                          const countText = `${p.errors.openCount}${p.errors.openCapped ? "+" : ""}`;
                          const title = isStaleError
                            ? `${countText} open errors (last known — count may be out of date)`
                            : `${countText} open errors`;
                          return (
                            <span
                              className="shrink-0 rounded-full border border-lining bg-surface-2 px-1.5 font-mono text-micro font-medium tabular-nums text-urgent"
                              title={title}
                            >
                              ! {countText}
                              {isStaleError ? " last known" : ""}
                            </span>
                          );
                        })()}
                        {p.lastActivityAt ? (
                          <span className="font-mono text-xs tabular-nums text-ink-subtle">
                            <RelativeTime iso={p.lastActivityAt} />
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-ink-subtle">—</span>
                        )}
                      </div>
                    </Link>

                    <div className="hidden w-36 shrink-0 items-center justify-end gap-1 pr-3 opacity-0 transition-opacity duration-(--duration-fast) ease-standard group-hover:opacity-100 group-focus-within:opacity-100 lg:flex">
                      {p.repos.length === 0 ? (
                        <ButtonLink href="/settings/integrations" size="sm" variant="ghost">
                          Link repo
                        </ButtonLink>
                      ) : (
                        <>
                          <ButtonLink href={`/issues?project=${projectQ}`} size="sm" variant="ghost">
                            Issues
                          </ButtonLink>
                          <ButtonLink href={`/roadmap?project=${projectQ}`} size="sm" variant="ghost">
                            Roadmap
                          </ButtonLink>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
