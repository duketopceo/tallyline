"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@tallyline/silver-lining/react";
import { useMeta } from "./providers";
import { StreamIndicator } from "./ui";

// Live data never moves rows under the cursor (Silver Lining section 9):
// events from other actors are counted in batches of at most one per 250ms
// and surfaced as a "N new" pill; the list only changes when the user clicks.
export function useLiveCount(opts?: { enabled?: boolean }): { count: number; down: boolean; reset: () => void } {
  const meta = useMeta();
  const [count, setCount] = useState(0);
  const [down, setDown] = useState(false);
  const pending = useRef(0);
  const enabled = opts?.enabled ?? true;

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    const onMessage = (msg: MessageEvent) => {
      try {
        const e = JSON.parse(msg.data as string) as { entityType?: string; action?: string; actorType?: string; actorId?: string | null };
        if (e.entityType !== "issue" || e.action === "session_update") return;
        if (e.actorType === "human" && e.actorId === meta.userId) return; // my own edit
        pending.current += 1;
      } catch {
        // malformed frame
      }
    };
    let es: EventSource | null = null;
    let cancelled = false;
    // start the stream at the newest event so history is not replayed as "new"
    void (async () => {
      let after = "";
      try {
        const r = await fetch("/api/events?limit=1", { cache: "no-store" });
        const b = r.ok ? ((await r.json()) as { events?: { id: string | number }[] }) : null;
        if (b?.events?.[0]) after = `?after=${b.events[0].id}`;
      } catch {
        // fall through: stream from now without a cursor
      }
      if (cancelled) return;
      es = new EventSource(`/api/events/stream${after}`);
      es.onmessage = onMessage;
      // §16: surface the stream dropping — EventSource retries natively, we
      // just make the gap visible instead of silently going stale.
      es.onerror = () => setDown(true);
      es.onopen = () => setDown(false);
    })();
    const t = setInterval(() => {
      if (pending.current) {
        const n = pending.current;
        pending.current = 0;
        setCount((c) => c + n);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearInterval(t);
      es?.close();
    };
  }, [enabled, meta.userId]);

  const reset = useCallback(() => {
    pending.current = 0;
    setCount(0);
  }, []);
  return { count, down, reset };
}

export function NewPill({ count, down, onShow }: { count: number; down?: boolean; onShow: () => void }) {
  if (!count) {
    if (!down) return null;
    return (
      <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
        <span className="sl-glass-popover inline-flex h-7 items-center rounded-pill px-1.5 text-xs font-medium text-ink-subtle">
          <StreamIndicator state="reconnecting" label="Reconnecting to updates…" />
        </span>
      </div>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
      <Button size="sm" variant="primary" onClick={onShow} data-new-pill className="pointer-events-auto tabular-nums">
        {count} new {count === 1 ? "update" : "updates"}: show
      </Button>
    </div>
  );
}
