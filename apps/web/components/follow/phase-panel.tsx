"use client";

import Link from "next/link";
import type { FollowCore } from "@tallyline/types";
import { ButtonLink, Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";
import { currentPhase } from "@/lib/follow";
import { Meter } from "./atoms";
import type { PanelData } from "./use-panel";
import { Panel, PanelEmpty, PanelError } from "./panel";

export function PhasePanel({ core, projectId }: { core: PanelData<FollowCore>; projectId: string }) {
  const q = encodeURIComponent(projectId);
  if (core.status === "loading") {
    return (
      <Panel id="roadmap" title="Roadmap phase">
        <SkeletonRegion label="Loading the roadmap phase">
          <div className="space-y-2 px-3 pb-3 pt-1">
            <Skeleton width="75%" />
            <Skeleton height="0.25rem" width="100%" />
            <Skeleton width="50%" />
          </div>
        </SkeletonRegion>
      </Panel>
    );
  }
  if (core.status === "error" || !core.data) {
    return (
      <Panel id="roadmap" title="Roadmap phase">
        <PanelError title="The roadmap phase did not load" reason={core.error ?? "The server could not be reached."} onRetry={core.reload} retrying={core.busy} />
      </Panel>
    );
  }
  const { current, next } = currentPhase(core.data);
  if (!current) {
    return (
      <Panel id="roadmap" title="Roadmap phase">
        <PanelEmpty message="No milestones yet." detail="Phases in an imported plan become milestones." action={<ButtonLink href={`/roadmap?project=${q}`}>Open roadmap</ButtonLink>} />
      </Panel>
    );
  }
  return (
    <Panel id="roadmap" title="Roadmap phase">
      <div className="px-3 pb-3 pt-1">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-display text-body font-semibold text-ink" title={current.title}>
            {current.title}
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
            {current.progress.done}/{current.progress.total}
          </span>
        </div>
        <div className="mt-2">
          <Meter done={current.progress.done} total={current.progress.total} />
        </div>
        {next ? (
          <p className="mt-2 truncate text-xs text-ink-subtle" title={next.title}>
            Next: {next.title}
            {next.targetDate ? <span className="font-mono tabular-nums"> ({next.targetDate})</span> : null}
          </p>
        ) : null}
        <p className="mt-2 flex gap-3 text-xs">
          <Link href={`/roadmap?project=${q}`} className="text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Open roadmap
          </Link>
          <Link href={`/projects/${q}/updates`} className="text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Updates and errors
          </Link>
        </p>
      </div>
    </Panel>
  );
}
