"use client";

import type { FollowVersion, FollowVersions } from "@tallyline/types";
import { absTime, githubHref, relTime, splitVersions } from "@/lib/follow";
import type { PanelData } from "./use-panel";
import { Panel, PanelEmpty, PanelError, PanelSkeleton } from "./panel";

function VersionRow({ v, now, muted }: { v: FollowVersion; now: number; muted: boolean }) {
  return (
    <a
      href={githubHref(v.url) ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-9 items-center gap-2 border-b border-lining-faint px-3 text-body hover:bg-surface-1 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <span className={`w-20 shrink-0 truncate font-mono text-xs tabular-nums ${muted ? "text-ink-muted" : "text-ink"}`} title={v.tag}>
        {v.tag}
      </span>
      <span className="min-w-0 flex-1 truncate text-ink-subtle" title={v.notes || v.tag}>
        {v.notes}
      </span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle" title={v.publishedAt ? absTime(v.publishedAt) : undefined}>
        {v.publishedAt ? relTime(v.publishedAt, now) : ""}
      </span>
    </a>
  );
}

export function VersionsPanel({ versions, now }: { versions: PanelData<FollowVersions>; now: number }) {
  if (versions.status === "loading") {
    return (
      <Panel id="versions" title="Versions">
        <PanelSkeleton rows={3} label="Loading versions" />
      </Panel>
    );
  }
  if (versions.status === "error" || !versions.data || versions.data.state === "error") {
    return (
      <Panel id="versions" title="Versions">
        <PanelError title="Versions did not load" reason={versions.data?.message ?? versions.error ?? "GitHub did not answer. The other panels are unaffected."} onRetry={versions.reload} retrying={versions.busy} />
      </Panel>
    );
  }
  const { lead, other } = splitVersions(versions.data);
  if (versions.data.items.length === 0) {
    return (
      <Panel id="versions" title="Versions" count={0}>
        <PanelEmpty message="No releases or tags yet." />
      </Panel>
    );
  }
  return (
    <Panel id="versions" title="Versions" count={versions.data.items.length}>
      {versions.data.asOf ? (
        <p className="px-3 pb-1 font-mono text-micro tabular-nums text-ink-subtle">cached, as of {absTime(versions.data.asOf).slice(11)}</p>
      ) : null}
      {lead.map((v) => (
        <VersionRow key={`${v.repo}@${v.tag}`} v={v} now={now} muted={false} />
      ))}
      {other.length > 0 ? (
        <>
          <p className="flex h-8 items-end px-3 text-xs text-ink-subtle">Other series</p>
          {other.map((v) => (
            <VersionRow key={`${v.repo}@${v.tag}`} v={v} now={now} muted />
          ))}
        </>
      ) : null}
    </Panel>
  );
}
