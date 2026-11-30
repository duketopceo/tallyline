"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

export default function RootError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    captureWebException(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <ErrorState
          title="This page failed to load"
          detail="Something went wrong while rendering. Retry, or come back in a few minutes."
          actionLabel="Retry"
          onAction={reset}
        />
      </div>
    </main>
  );
}
