"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { parseStreamEvent, REFETCH_DEBOUNCE_MS, type StreamEvent } from "@/lib/follow";
import type { RunCounts } from "@/lib/sidebar-nav";

// One workspace event stream for the whole app shell (KTD7). The sidebar badges and the Follow
// screen both read it, so a tab holds one EventSource for runs, not one per consumer.

export type StreamState = "connecting" | "live" | "reconnecting";
type Listener = (e: StreamEvent) => void;

interface RunStreamValue {
  state: StreamState;
  counts: Record<string, RunCounts>;
  /** subscribe to parsed issue events; returns the unsubscribe */
  subscribe: (fn: Listener) => () => void;
}

const Ctx = createContext<RunStreamValue | null>(null);

export function useRunStream(): RunStreamValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("RunStreamProvider missing");
  return v;
}

interface PortfolioCounts {
  projects?: { id: string; liveRuns?: number; waitingRuns?: number }[];
}

async function loadCounts(signal: AbortSignal): Promise<Record<string, RunCounts> | null> {
  try {
    const res = await fetch("/api/portfolio", { cache: "no-store", signal });
    if (!res.ok) return null;
    const body = (await res.json()) as PortfolioCounts;
    return Object.fromEntries((body.projects ?? []).map((p) => [p.id, { live: p.liveRuns ?? 0, waiting: p.waitingRuns ?? 0 }]));
  } catch {
    return null;
  }
}

function useRunStreamSource(): RunStreamValue {
  const [state, setState] = useState<StreamState>("connecting");
  const [counts, setCounts] = useState<Record<string, RunCounts>>({});
  const listeners = useRef(new Set<Listener>());
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aborter = useRef<AbortController | null>(null);

  const refreshCounts = useCallback(() => {
    aborter.current?.abort();
    const ctl = new AbortController();
    aborter.current = ctl;
    void loadCounts(ctl.signal).then((next) => {
      // a failed read keeps the badges the screen already has
      if (next && !ctl.signal.aborted) setCounts(next);
    });
  }, []);

  useEffect(() => {
    refreshCounts();
    if (typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let backoff = 2_000;
    let cursor = "";
    const connect = () => {
      es = new EventSource(`/api/events/stream${cursor}`);
      es.onopen = () => {
        backoff = 2_000;
        setState("live");
      };
      es.onerror = () => {
        setState("reconnecting");
        // the browser retries a dropped stream itself; one the server closed (401, 5xx) it does not
        if (es && es.readyState === EventSource.CLOSED && !cancelled) {
          es.close();
          retry = setTimeout(connect, backoff);
          backoff = Math.min(backoff * 2, 30_000);
        }
      };
      es.onmessage = (msg) => {
        const e = parseStreamEvent(msg.data as string);
        if (!e || e.entityType !== "issue") return;
        for (const fn of listeners.current) fn(e);
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(refreshCounts, REFETCH_DEBOUNCE_MS);
      };
    };
    void (async () => {
      // start at the newest event so history is not replayed as news
      try {
        const r = await fetch("/api/events?limit=1", { cache: "no-store" });
        const b = r.ok ? ((await r.json()) as { events?: { id: string | number }[] }) : null;
        if (b?.events?.[0]) cursor = `?after=${b.events[0].id}`;
      } catch {
        // stream from now without a cursor
      }
      if (!cancelled) connect();
    })();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      es?.close();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      aborter.current?.abort();
    };
  }, [refreshCounts]);

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  return useMemo(() => ({ state, counts, subscribe }), [state, counts, subscribe]);
}

export function RunStreamProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useRunStreamSource()}>{children}</Ctx.Provider>;
}
