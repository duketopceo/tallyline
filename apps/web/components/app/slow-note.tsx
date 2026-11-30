"use client";

import { useEffect, useState } from "react";
import { Button } from "@tallyline/silver-lining/react";

export function SlowNote({ className = "" }: { className?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!slow) return null;
  // aria-busy=false exempts this subtree from the skeleton's busy
  // status region so the delayed message is actually announced.
  return (
    <p
      role="status"
      aria-live="polite"
      aria-busy="false"
      className={`flex items-center gap-2 px-4 pb-3 text-micro text-ink-subtle ${className}`}
    >
      Still loading — the API is slow to answer.
      <Button size="sm" onClick={() => window.location.reload()}>
        Retry
      </Button>
    </p>
  );
}
