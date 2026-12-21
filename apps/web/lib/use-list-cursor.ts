"use client";

import { useCallback, useRef, type KeyboardEvent } from "react";

// Row focus stepping for list views: j/ArrowDown, k/ArrowUp, Home, End.
// Clamped at both ends, never wraps; returns -1 for an empty list.
export function stepCursor(current: number, key: string, count: number): number {
  if (count <= 0) return -1;
  const last = count - 1;
  switch (key) {
    case "j":
    case "ArrowDown":
      return current < 0 ? 0 : Math.min(last, current + 1);
    case "k":
    case "ArrowUp":
      return current < 0 ? 0 : Math.max(0, current - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return current;
  }
}

// Shared keyboard cursor hook for vertical list surfaces (Portfolio, Issues, Triage, Review).
export function useListCursor<T extends HTMLElement = HTMLAnchorElement>(count: number) {
  const refs = useRef<(T | null)[]>([]);

  const itemRef = useCallback(
    (index: number) => (el: T | null) => {
      refs.current[index] = el;
    },
    [],
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || count <= 0) return;
      const current = refs.current.findIndex((el) => el === document.activeElement);
      const next = stepCursor(current, e.key, count);
      if (next !== current && next >= 0) {
        e.preventDefault();
        refs.current[next]?.focus();
      }
    },
    [count],
  );

  return { itemRef, onKeyDown };
}
