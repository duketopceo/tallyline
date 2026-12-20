"use client";

import { Button, ButtonLink, Input } from "@tallyline/silver-lining/react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { RelativeTime } from "@/components/primitives";
import {
  activeCount,
  activityText,
  errorChip,
  nextRowIndex,
  openCount,
  portfolioTotals,
  sortProjects,
  type PortfolioProject,
} from "@/lib/portfolio";
import { projectHealth } from "@/components/roadmap-client";
import { milestoneStatus } from "@/lib/roadmap-pulse";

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

type MatrixFilter = "all" | "active" | "errors" | "linked" | "unlinked";

const FILTERS: { id: MatrixFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "errors", label: "Errors" },
  { id: "linked", label: "Repo linked" },
  { id: "unlinked", label: "No repo" },
];

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse items-start px-4 py-1 first:pl-0">
      <dt className="text-micro uppercase tracking-wider text-ink-subtle">{label}</dt>
      <dd className="font-mono text-headline font-semibold tabular-nums leading-tight">{value}</dd>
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

// Dense Macro/Apple-style Portfolio Matrix: every repo & project in one scannable table
// with instant search, filter pills, progress bars, milestones, and j/k navigation.
export function PortfolioOverview({ projects, now }: { projects: PortfolioProject[]; now: number }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MatrixFilter>("all");
  const sorted = useMemo(() => sortProjects(projects), [projects]);
  const totals = useMemo(() => portfolioTotals(sorted), [sorted]);
  const linkedCount = useMemo(() => new Set(sorted.flatMap((p) => p.repos)).size, [sorted]);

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

  const rows = useRef<(HTMLAnchorElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent<HTMLUListElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey || list.length === 0) return;
    const current = rows.current.findIndex((el) => el === document.activeElement);
    const next = nextRowIndex(current, e.key, list.length);
    if (next !== current && next >= 0) {
      e.preventDefault();
      rows.current[next]?.focus();
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <dl
        className="flex flex-wrap divide-x divide-lining-faint border-b border-lining-faint bg-surface-1 px-4 py-3"
        aria-label="Totals across all projects"
      >
        <Stat label="projects" value={totals.projects} />
        <Stat label="repos linked" value={linkedCount} />
        <Stat label="open tickets" value={totals.open} />
        <Stat label="in progress" value={totals.inProgress} />
        <Stat label="done" value={totals.done} />
        <Stat label="open errors" value={totals.errors} />
      </dl>

      <div className="flex flex-wrap items-center gap-2 border-b border-lining-faint bg-canvas px-4 py-2">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter projects">
          {FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={filter === f.id ? "primary" : "ghost"}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </Button>
          ))}
        </div>
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {sorted.some((p) => p.repos.length === 0) && (
            <ButtonLink href="/settings/integrations" size="sm">
              Attach repos
            </ButtonLink>
          )}
          <div className="w-full sm:w-64">
            <Input
              label="Filter repos or projects"
              labelHidden
              placeholder="Filter repos or projects…"
              size="sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div
        aria-hidden
        className="hidden border-b border-lining-faint bg-surface-1 px-4 py-1.5 font-mono text-micro uppercase tracking-wider text-ink-subtle md:grid md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:gap-x-6"
      >
        <span>Project &amp; repo</span>
        <span>Progress &amp; roadmap</span>
        <span>Status &amp; recent activity</span>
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
            const health = projectHealth(p, p.progress.done, p.progress.total, now);
            const chip = errorChip(p.errors);
            const nextMilestone = p.milestones.items.find((m) => !m.done) ?? null;
            const ms = nextMilestone ? milestoneStatus(nextMilestone, now) : null;
            return (
              <li key={p.id} className="border-b border-lining-faint">
                <Link
                  ref={(el) => {
                    rows.current[idx] = el;
                  }}
                  href={`/projects/${encodeURIComponent(p.id)}`}
                  aria-label={`${p.name}, ${p.progress.percent}% done, ${openCount(p.counts)} open tickets${p.waitingRuns > 0 ? `, ${p.waitingRuns} waiting` : ""}${p.liveRuns > 0 ? `, ${p.liveRuns} live` : ""}. Open project`}
                  className="grid gap-x-6 gap-y-2 px-4 py-3 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accent md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.2fr)]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold">{p.name}</h2>
                      <span className="shrink-0 rounded-full border border-lining bg-surface-1 px-2 py-0.5 font-mono text-micro uppercase text-ink-subtle">
                        {STATUS_LABEL[p.status] ?? p.status}
                      </span>
                      <RunBadges live={p.liveRuns} waiting={p.waitingRuns} />
                    </div>
                    {health && (
                      <p className={`mt-1 text-xs ${health.tone}`}>
                        <span aria-hidden="true">{health.glyph} </span>
                        {health.label}
                        {p.targetDate && (
                          <span className="text-ink-subtle">
                            {" "}· target{" "}
                            {new Date(p.targetDate).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        )}
                      </p>
                    )}
                    <p className="mt-1 truncate font-mono text-micro text-ink-subtle">
                      {p.repos.length === 0 ? "no repo linked" : p.repos.join(", ")}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3"
                        role="progressbar"
                        aria-label={`${p.name} progress`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={p.progress.percent}
                      >
                        <div className="h-full bg-healthy/70" style={{ width: `${p.progress.percent}%` }} />
                      </div>
                      <span className="w-9 text-right font-mono text-xs tabular-nums">{p.progress.percent}%</span>
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-ink-subtle">
                      {openCount(p.counts)} open · {activeCount(p.counts)} in progress · {p.counts["done"] ?? 0} done
                    </p>
                    <p className="mt-0.5 text-xs text-ink-subtle">
                      {p.milestones.total === 0 ? (
                        "No milestones"
                      ) : (
                        <>
                          <span className="tabular-nums">
                            {p.milestones.completed}/{p.milestones.total}
                          </span>{" "}
                          milestones
                          {nextMilestone && ms && (
                            <span className={MILESTONE_TONE[ms.tone]}>
                              {" "}· next: {nextMilestone.title} (
                              <span className="tabular-nums">
                                {nextMilestone.progress.done}/{nextMilestone.progress.total}
                              </span>
                              , {ms.label})
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className={`text-xs ${chip.tone}`} title={chip.detail}>
                      <span aria-hidden="true">{chip.glyph} </span>
                      {chip.label}
                    </p>
                    {p.recent.length === 0 ? (
                      <p className="mt-1 text-xs text-ink-subtle">No activity in the last 30 days.</p>
                    ) : (
                      <ul className="mt-1 flex flex-col gap-0.5">
                        {p.recent.slice(0, 3).map((a) => (
                          <li key={a.id} className="flex items-center gap-2 text-xs">
                            <span className="shrink-0 font-mono text-ink-muted">{a.issueKey}</span>
                            <span className="truncate text-ink-subtle">{activityText(a)}</span>
                            <span className="ml-auto font-mono tabular-nums text-ink-subtle">
                              <RelativeTime iso={a.createdAt} />
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
