"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// One loader per endpoint, so each panel loads, empties and fails on its own (R5, KTD10).
// A refetch keeps the rows on screen: a failed one sets `staleAt` and the screen shows the banner.

export interface PanelData<T> {
  status: "loading" | "ready" | "error";
  data: T | null;
  /** plain-words reason of the failure: the API's own message when it sent one */
  error: string | null;
  /** a refetch failed while rows are on screen: when the data on screen was fetched */
  staleAt: number | null;
  /** the last successful read, epoch ms */
  fetchedAt: number | null;
  /** a retry or refetch is in flight */
  busy: boolean;
  /** reload; keeps what is on screen */
  reload: () => void;
}

async function messageOf(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: unknown } };
    if (typeof body.error?.message === "string" && body.error.message) return body.error.message;
  } catch {
    // not JSON: fall through to the status words
  }
  return `The server answered ${res.status}.`;
}

export function usePanelData<T>(url: string, isShape: (x: unknown) => x is T): PanelData<T> {
  const [state, setState] = useState<Omit<PanelData<T>, "reload">>({ status: "loading", data: null, error: null, staleAt: null, fetchedAt: null, busy: false });
  const aborter = useRef<AbortController | null>(null);
  const shape = useRef(isShape);
  shape.current = isShape;

  const load = useCallback(async () => {
    aborter.current?.abort();
    const ctl = new AbortController();
    aborter.current = ctl;
    setState((s) => ({ ...s, busy: true }));
    try {
      const res = await fetch(url, { cache: "no-store", signal: ctl.signal });
      if (!res.ok) throw new Error(await messageOf(res));
      const body: unknown = await res.json().catch(() => null);
      if (!shape.current(body)) throw new Error("The server sent an answer this screen cannot read.");
      setState({ status: "ready", data: body, error: null, staleAt: null, fetchedAt: Date.now(), busy: false });
    } catch (err) {
      if (ctl.signal.aborted) return;
      const reason = err instanceof Error && err.message && !(err instanceof TypeError) ? err.message : "The server could not be reached.";
      setState((s) =>
        s.data
          ? { ...s, status: "ready", error: reason, staleAt: s.fetchedAt, busy: false }
          : { status: "error", data: null, error: reason, staleAt: null, fetchedAt: null, busy: false },
      );
    }
  }, [url]);

  useEffect(() => {
    void load();
    return () => aborter.current?.abort();
  }, [load]);

  const reload = useCallback(() => void load(), [load]);
  return { ...state, reload };
}
