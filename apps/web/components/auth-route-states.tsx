"use client";

import { useEffect } from "react";
import { Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";
import { ErrorState } from "@/components/error-state";
import { captureWebException } from "@/lib/telemetry";

// Route states for the signed-out (auth) pages. These pages sit outside the (app) shell, so nothing
// here may use the shell's providers: only the kit, the root telemetry reporter and plain markup.

export function AuthSkeleton({ label, fields = 2 }: { label: string; fields?: number }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-sm border border-lining bg-surface-1 p-6">
        <SkeletonRegion label={label}>
          <div className="flex items-center gap-2">
            <Skeleton shape="circle" className="size-6" />
            <Skeleton width="5rem" />
          </div>
          <div className="mt-3">
            <Skeleton width="55%" height="1.25rem" />
          </div>
          <div className="mt-5 space-y-4">
            {Array.from({ length: fields }, (_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton width="4rem" />
                <Skeleton shape="block" height="2rem" />
              </div>
            ))}
            <Skeleton shape="block" height="2rem" />
          </div>
        </SkeletonRegion>
      </div>
    </main>
  );
}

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
