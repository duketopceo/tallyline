"use client";

import type { FollowCore, FollowVersions } from "@tallyline/types";
import { summarize } from "@/lib/follow";

/** What the detail pane shows when nothing is pinned, live or selected: never blank. */
export function ProjectSummary({ core, versions }: { core: FollowCore; versions: FollowVersions | null }) {
  const s = summarize(core, versions);
  const rows: [string, string][] = [
    ["Plans", String(s.plans)],
    ["Units", String(s.units)],
    ["Done", String(s.byState.done)],
    ["Running or in review", String(s.byState.running + s.byState.in_review)],
    ["Queued", String(s.byState.queued)],
    ["Last release", s.lastRelease ?? "None yet"],
  ];
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4" data-follow-detail="summary">
      <h2 className="font-display text-title font-medium text-ink">Project summary</h2>
      <p className="mt-1 text-body text-ink-subtle">No run is live or waiting. Select a row to see it here.</p>
      <dl className="mt-4 border-t border-lining-faint">
        {rows.map(([k, v]) => (
          <div key={k} className="flex h-9 items-center justify-between border-b border-lining-faint text-body">
            <dt className="text-ink-subtle">{k}</dt>
            <dd className="font-mono tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
