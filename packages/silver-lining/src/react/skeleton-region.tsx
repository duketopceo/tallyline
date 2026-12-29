"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./button.tsx";

export interface SkeletonRegionProps {
  /** Accessible name of the loading region, for example "Loading issues". */
  label: string;
  /** Retry action of the slow-load line. Defaults to reloading the page. */
  onRetry?: () => void;
  /** After this long the region adds the slow-load line and a Retry. Default 4000 ms. */
  slowAfterMs?: number;
  children: ReactNode;
}

/** Wraps skeleton content in an aria-busy region that says so when the server is slow. */
export function SkeletonRegion({ label, onRetry, slowAfterMs = 4000, children }: SkeletonRegionProps) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(t);
  }, [slowAfterMs]);
  return (
    <div data-sl-control="skeleton-region">
      <div role="status" aria-busy="true" aria-label={label}>
        {children}
      </div>
      {slow ? (
        // outside the busy region, so assistive technology announces it
        <div role="status" className="flex items-center gap-3 border-t border-lining-faint px-3 py-2">
          <p className="text-xs text-ink-subtle">Still loading. The server is slow to answer.</p>
          <Button size="sm" onClick={onRetry ?? (() => window.location.reload())}>
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  );
}
