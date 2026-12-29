"use client";

import { IconButton } from "@tallyline/silver-lining/react";
import { IconCycle } from "@/components/app/icons";
import { StreamIndicator } from "@/components/app/ui";
import { absTime, updatedText } from "@/lib/follow";
import type { StreamState } from "./run-stream";

/** The toolbar's right edge: stream state, how fresh the data is, and a refetch. */
export function StreamStatus({ state, fetchedAt, now, busy, onRefresh }: { state: StreamState; fetchedAt: number | null; now: number; busy: boolean; onRefresh: () => void }) {
  return (
    <div className="ml-auto flex shrink-0 items-center gap-3 text-xs" data-follow-toolbar>
      <StreamIndicator state={state} />
      {fetchedAt ? (
        <span className="hidden font-mono tabular-nums text-ink-subtle sm:inline" title={absTime(fetchedAt)}>
          {updatedText(fetchedAt, now)}
        </span>
      ) : null}
      <IconButton label="Refresh" shortcut="r" icon={<IconCycle size={16} />} disabled={busy} onClick={onRefresh} />
    </div>
  );
}
