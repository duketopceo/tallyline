"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

export default function StatusError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    captureWebException(error);
  }, [error]);

  return (
    <ErrorState
      title="Status failed to load"
      detail="This page could not render the health check. Retry in a few minutes; if it persists, tell the admin who runs this instance."
      actionLabel="Retry"
      onAction={reset}
    />
  );
}
