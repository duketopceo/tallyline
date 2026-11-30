"use client";

import type { FollowCi, FollowCore } from "@tallyline/types";
import { Button, Skeleton } from "@tallyline/silver-lining/react";
import { absTime, CI_STATUS, ciFor, ciStatus } from "@/lib/follow";
import { StatusBadge } from "./atoms";
import type { PanelData } from "./use-panel";
import { Panel, PanelEmpty, PanelError, PanelSkeleton } from "./panel";

type Pr = FollowCore["pullRequests"][number];

/** The CI badge of one PR row. Its words come from the status table. */
export function CiCell({ pr, ci, noRepo }: { pr: Pr; ci: PanelData<FollowCi>; noRepo: boolean }) {
  if (noRepo) return <StatusBadge tone="neutral" label="No repo bound" />;
  if (ci.status === "loading") return <Skeleton width="4rem" />;
  if (ci.status === "error" || !ci.data || ci.data.state === "error") return <StatusBadge tone="attention" label="CI error" />;
  const item = ciFor(ci.data, pr);
  // a PR on a repo the project does not bind is never read: say so, do not guess
  if (!item) return <StatusBadge tone="neutral" label="No checks" />;
  const [tone, label] = ciStatus(item);
  return <StatusBadge tone={tone} label={label} />;
}

/** Retry for a PR whose CI read failed. It sits beside the row link, never inside it, and refetches only CI. */
export function CiRetry({ pr, ci }: { pr: Pr; ci: PanelData<FollowCi> }) {
  const item = ci.status === "ready" ? ciFor(ci.data, pr) : null;
  if (item?.state !== "error") return null;
  return (
    <Button size="sm" variant="ghost" className="ml-2" onClick={ci.reload} loading={ci.busy} loadingLabel="Retrying…">
      Retry
    </Button>
  );
}

/** The CI panel: one summary line over the PR rows, loading, empty and failing on its own endpoint. */
export function CiBlock({ ci, hasPrs }: { ci: PanelData<FollowCi>; hasPrs: boolean }) {
  if (ci.status === "loading") {
    return (
      <Panel id="ci" title="CI" nested>
        <PanelSkeleton rows={1} label="Loading CI" />
      </Panel>
    );
  }
  if (ci.status === "error" || !ci.data || ci.data.state === "error") {
    return (
      <Panel id="ci" title="CI" nested>
        <PanelError title="CI did not load" reason={ci.data?.message ?? ci.error ?? "GitHub did not answer. The other panels are unaffected."} onRetry={ci.reload} retrying={ci.busy} />
      </Panel>
    );
  }
  const counts = new Map<keyof typeof CI_STATUS, number>();
  for (const i of ci.data.items) counts.set(i.state, (counts.get(i.state) ?? 0) + 1);
  if (ci.data.items.length === 0) {
    return (
      <Panel id="ci" title="CI" nested>
        <PanelEmpty message={hasPrs ? "No CI results for these pull requests." : "No CI results to show."} />
      </Panel>
    );
  }
  const summary = [...counts.entries()].map(([state, n]) => `${n} ${CI_STATUS[state][1].toLowerCase()}`).join(" · ");
  return (
    <Panel id="ci" title="CI" nested>
      <p className="px-3 pb-1 text-xs text-ink-subtle">
        <span className="font-mono tabular-nums">{summary}</span>
        {ci.data.asOf ? <span className="font-mono tabular-nums" title={absTime(ci.data.asOf)}> · cached, as of {absTime(ci.data.asOf).slice(11)}</span> : null}
      </p>
    </Panel>
  );
}
