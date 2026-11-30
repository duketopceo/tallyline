"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

// Segment-level boundary: a route's own failure, contained — the shell and
// siblings keep working. Root-level failures still hit (app)/error.tsx.
export function SegmentError({ label, error, reset }: { label: string; error: Error; reset: () => void }) {
  useEffect(() => {
    captureWebException(error);
  }, [error]);

  return (
    <div className="p-6">
      <ErrorState
        title={`${label} failed to load`}
        detail="The rest of the app is fine. Retry below; if it keeps failing the API may be down."
        actionLabel="Retry"
        onAction={reset}
      />
    </div>
  );
}
