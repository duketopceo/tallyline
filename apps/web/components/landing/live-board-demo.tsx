"use client";

import { Button } from "@tallyline/silver-lining/react";
import { useEffect, useState } from "react";
import { Glint, StateGlyph } from "@/components/app/ui";

type DemoTab = "board" | "sync" | "review";
type DemoState = "triage" | "in_progress" | "in_review" | "done";
type HeroState = "static" | "live";

interface DemoIssue {
  key: string;
  title: string;
  state: DemoState;
  actor: string;
  isAgent: boolean;
  pr: string;
  note: string;
}

const COLUMNS: { id: DemoState; label: string }[] = [
  { id: "triage", label: "Triage" },
  { id: "in_progress", label: "In Progress" },
  { id: "in_review", label: "In Review" },
  { id: "done", label: "Done" },
];

const INITIAL_ISSUES: DemoIssue[] = [
  {
    key: "TLY-42",
    title: "Mirror ROADMAP.md tables into milestones",
    state: "in_progress",
    actor: "claude",
    isAgent: true,
    pr: "PR#354",
    note: "Parsed 34 plan files with zero warnings; pushing milestone update.",
  },
  {
    key: "TLY-43",
    title: "Add scoped key expiry warnings in CLI doctor",
    state: "in_review",
    actor: "codex",
    isAgent: true,
    pr: "PR#358",
    note: "Ready for human review. All Postgres and unit tests passed.",
  },
  {
    key: "TLY-44",
    title: "Tighten sidebar labels to three core sections",
    state: "done",
    actor: "cursor",
    isAgent: true,
    pr: "PR#357",
    note: "Approved and merged into main with full token parity.",
  },
  {
    key: "TLY-45",
    title: "Expose llms.txt and sitemap for answer engines",
    state: "triage",
    actor: "luke",
    isAgent: false,
    pr: "PR#359",
    note: "New request from intake. Assign an agent or move to In Progress.",
  },
];

const SYNC_REPOS = [
  { name: "duketopceo/tallyline", sha: "e6a18e4", plans: 34, done: 71, total: 191, state: "ok" },
  { name: "duketopceo/wisp", sha: "286cd16", plans: 78, done: 119, total: 462, state: "ok" },
  { name: "duketopceo/open-computer", sha: "626369f", plans: 34, done: 130, total: 354, state: "ok" },
  { name: "duketopceo/kate", sha: "fa21ea3", plans: 18, done: 54, total: 165, state: "ok" },
];

const FLOW: DemoState[] = ["triage", "in_progress", "in_review", "done"];

// Active-motion interactive hero replacing Three.js: zero WebGL, pure semantic
// Silver Lining tokens, strictly honoring the 120/150/180 ms ease-standard budget
// and prefers-reduced-motion. Preserves data-hero="static" on SSR and flips to
// data-hero="live" on mount when motion is allowed.
export function LiveBoardDemo() {
  const [heroState, setHeroState] = useState<HeroState>("static");
  const [tab, setTab] = useState<DemoTab>("board");
  const [issues, setIssues] = useState<DemoIssue[]>(INITIAL_ISSUES);
  const [selectedKey, setSelectedKey] = useState<string>("TLY-42");
  const [paused, setPaused] = useState(false);
  const [reviewOutcome, setReviewOutcome] = useState<"pending" | "approved" | "returned">("pending");
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    setHeroState("live");
    const onChange = () => {
      if (mq.matches) {
        setHeroState("static");
        setPaused(true);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (heroState !== "live" || paused || tab !== "board") return;
    const timer = window.setInterval(() => {
      setIssues((prev) =>
        prev.map((item) => {
          if (item.key !== "TLY-42") return item;
          const idx = FLOW.indexOf(item.state);
          const next = FLOW[(idx + 1) % FLOW.length]!;
          return { ...item, state: next };
        }),
      );
      setSelectedKey("TLY-42");
    }, 2800);
    return () => window.clearInterval(timer);
  }, [heroState, paused, tab]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const advanceIssue = (key: string) => {
    setPaused(true);
    setIssues((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const idx = FLOW.indexOf(item.state);
        const next = FLOW[(idx + 1) % FLOW.length]!;
        showToast(`${item.key} moved to ${COLUMNS.find((c) => c.id === next)!.label}`);
        return { ...item, state: next };
      }),
    );
    setSelectedKey(key);
  };

  const selected = issues.find((i) => i.key === selectedKey) ?? issues[0]!;

  return (
    <div
      data-hero={heroState}
      className="sl-glass-overlay sl-bezel-deco relative mx-auto w-full max-w-6xl overflow-hidden rounded-md p-1.5"
    >
      <div className="overflow-hidden rounded-sm border border-lining-faint">
        {/* Window chrome + interactive mode switch */}
        <div className="sl-glass-chrome flex flex-wrap items-center gap-2 border-b border-[var(--sl-gold-hairline)] px-3 py-2 sm:px-4">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-accent" />
            <span className="size-2.5 rounded-full bg-lining-bright" />
            <span className="size-2.5 rounded-full bg-lining-strong" />
          </div>
          <span className="font-mono text-micro text-ink-subtle">tallyline.app · interactive preview</span>

          <div
            className="ml-auto flex flex-wrap items-center gap-0.5 rounded-sm border border-lining-faint bg-canvas p-0.5"
            role="group"
            aria-label="Preview modes"
          >
            {(
              [
                ["board", "Board"],
                ["sync", "Repo Sync"],
                ["review", "Review Queue"],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                variant={tab === id ? "primary" : "ghost"}
                aria-pressed={tab === id}
                onClick={() => {
                  setTab(id);
                  setPaused(true);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {/* Mode 1: Interactive Board + live peek inspector */}
        {tab === "board" && (
          <div className="grid grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="grid grid-cols-1 divide-y divide-lining-faint sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              {COLUMNS.map((col) => {
                const colItems = issues.filter((i) => i.state === col.id);
                return (
                  <div
                    key={col.id}
                    className="flex min-h-[216px] flex-col bg-canvas p-3"
                  >
                    <div className="mb-2 flex items-center gap-2 px-1">
                      <StateGlyph state={col.id} size={12} labelled={false} />
                      <span className="text-xs font-medium text-ink-muted">{col.label}</span>
                      <span className="ml-auto font-mono text-micro tabular-nums text-ink-subtle">
                        {colItems.length}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col gap-2">
                      {colItems.map((issue) => {
                        const active = issue.key === selected.key;
                        return (
                          <Button
                            key={issue.key}
                            variant="ghost"
                            onClick={() => {
                              setPaused(true);
                              setSelectedKey(issue.key);
                            }}
                            className={`!h-auto !w-full !flex-col !items-start !justify-start !gap-1.5 !whitespace-normal rounded-sm border p-2.5 text-left transition-colors duration-(--duration-base) ease-standard motion-reduce:transition-none ${
                              active
                                ? "border-accent bg-surface-2 text-ink"
                                : "border-lining bg-surface-1 text-ink-muted hover:bg-surface-2"
                            }`}
                          >
                            <div className="flex w-full items-center gap-1.5">
                              <StateGlyph state={issue.state} size={12} labelled={false} />
                              <span className="font-mono text-micro tabular-nums text-ink-subtle">
                                {issue.key}
                              </span>
                              {issue.isAgent && <Glint size={12} label={`Assigned to agent ${issue.actor}`} />}
                              <span className="ml-auto font-mono text-micro text-ink-subtle">
                                {issue.pr}
                              </span>
                            </div>
                            <span className="text-body font-medium leading-snug text-ink">
                              {issue.title}
                            </span>
                            <span className="font-mono text-micro text-ink-subtle">
                              @{issue.actor}
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="flex flex-col border-t border-lining-faint bg-surface-2 p-4 lg:border-l lg:border-t-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs tabular-nums text-ink">{selected.key}</span>
                <span className="rounded-full border border-lining bg-surface-1 px-2 py-0.5 font-mono text-micro text-ink-subtle">
                  {selected.pr}
                </span>
                {selected.isAgent && (
                  <span className="ml-auto inline-flex items-center gap-1 text-micro text-ink-muted">
                    <Glint size={12} label="" /> agent
                  </span>
                )}
              </div>
              <p className="mt-2.5 text-sm font-semibold leading-snug text-ink">{selected.title}</p>
              <p className="mt-2 text-body leading-relaxed text-ink-muted">{selected.note}</p>

              <div className="mt-4 space-y-1.5 border-t border-lining-faint pt-3 font-mono text-micro text-ink-subtle">
                <p>actor: @{selected.actor}</p>
                <p>state: {COLUMNS.find((c) => c.id === selected.state)!.label}</p>
                <p>playback: {heroState === "live" && !paused ? "auto-advancing" : "paused"}</p>
              </div>

              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Button size="sm" variant="primary" onClick={() => advanceIssue(selected.key)}>
                  Advance state
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPaused((p) => !p)}>
                  {paused ? "Resume" : "Pause"}
                </Button>
              </div>
            </aside>
          </div>
        )}

        {/* Mode 2: Live Repo Roadmap Sync preview */}
        {tab === "sync" && (
          <div className="bg-canvas p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="font-mono text-micro uppercase tracking-wider text-ink-subtle">
                One-way GitHub mirror
              </span>
              <span className="ml-auto font-mono text-micro tabular-nums text-healthy">4/4 repos ok</span>
            </div>
            <div className="overflow-x-auto border-t border-lining-faint bg-canvas">
              <div className="min-w-[520px] divide-y divide-lining-faint">
                {SYNC_REPOS.map((r) => {
                  const pct = Math.round((r.done / r.total) * 100);
                  return (
                    <div
                      key={r.name}
                      className="grid grid-cols-[minmax(0,1.4fr)_80px_72px_minmax(0,1fr)] items-center gap-4 px-4 py-3 text-body"
                    >
                      <span title={r.name} className="truncate font-mono text-xs text-ink">
                        {r.name}
                      </span>
                      <span className="font-mono text-micro tabular-nums text-ink-subtle">{r.sha}</span>
                      <span className="inline-flex w-fit items-center rounded-full border border-lining bg-surface-2 px-2 py-0.5 font-mono text-micro text-healthy">
                        {r.state}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className="h-full bg-healthy transition-[width] duration-(--duration-slow) ease-standard"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-20 text-right font-mono text-micro tabular-nums text-ink-subtle">
                          {r.done}/{r.total} ({r.plans}p)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Interactive Review Queue preview */}
        {tab === "review" && (
          <div className="grid grid-cols-1 divide-y divide-lining-faint bg-canvas lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
            <div className="p-5">
              <div className="flex items-center gap-2">
                <Glint size={12} label="Agent submission" />
                <span className="font-mono text-xs tabular-nums text-ink">TLY-43</span>
                <span className="font-mono text-micro text-ink-subtle">submitted by @codex</span>
                <span
                  className={`ml-auto rounded-full border border-lining bg-surface-2 px-2 py-0.5 font-mono text-micro ${
                    reviewOutcome === "approved"
                      ? "text-healthy"
                      : reviewOutcome === "returned"
                        ? "text-attention"
                        : "text-ink-muted"
                  }`}
                >
                  {reviewOutcome === "approved"
                    ? "approved"
                    : reviewOutcome === "returned"
                      ? "sent back"
                      : "in review"}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-ink">
                Add scoped key expiry warnings in CLI doctor
              </p>
              <p className="mt-2 text-body leading-relaxed text-ink-muted">
                Updated `tallyline doctor` to inspect token expiry metadata and emit a non-zero hint when a scoped
                key expires within 7 days.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setReviewOutcome("approved");
                    showToast("Approved TLY-43 (8s undo window)");
                  }}
                >
                  Approve (a)
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setReviewOutcome("returned");
                    showToast("Sent TLY-43 back with note");
                  }}
                >
                  Send back (r)
                </Button>
                {reviewOutcome !== "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setReviewOutcome("pending");
                      showToast("Reverted TLY-43 to In Review");
                    }}
                  >
                    Undo
                  </Button>
                )}
              </div>
            </div>

            <div className="p-5 font-mono text-micro leading-6 text-ink-muted">
              <p className="mb-2 uppercase tracking-wider text-ink-subtle">Session log</p>
              <p>1. claimed TLY-43 under @codex</p>
              <p>2. edited tools/cli/src/doctor.ts</p>
              <p>3. ran vitest · 14/14 passing</p>
              <p>4. linked PR#358 and moved to in_review</p>
            </div>
          </div>
        )}

        {toast && (
          <div
            role="status"
            className="border-t border-[var(--sl-gold-hairline)] bg-surface-2 px-4 py-2 font-mono text-micro text-ink-muted transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none"
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
