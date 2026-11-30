"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

// Error boundary body for the signed-out (auth) pages. Its own module so a route's error.tsx
// does not bundle the skeleton kit that auth-route-states pulls in for loading.tsx.
export function AuthRouteError({ label, error, reset }: { label: string; error: Error; reset: () => void }) {
  useEffect(() => {
    captureWebException(error);
  }, [error]);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <ErrorState
          title={`${label} failed to load`}
          detail="Something went wrong on our side. Your account is unchanged. Retry, or come back in a few minutes."
          actionLabel="Retry"
          onAction={reset}
        />
      </div>
    </main>
  );
}
