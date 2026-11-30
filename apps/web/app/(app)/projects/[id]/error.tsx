"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

export default function ProjectError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    captureWebException(error);
  }, [error]);

  return (
    <div className="p-4">
      <ErrorState
        title="The project did not render"
        detail="Something went wrong while drawing this project. Your data is unchanged."
        actionLabel="Retry"
        onAction={reset}
      />
    </div>
  );
}
