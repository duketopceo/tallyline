import { Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";

// Route states for the signed-out (auth) pages. These pages sit outside the (app) shell, so nothing
// here may use the shell's providers: only the kit, the root telemetry reporter and plain markup.

export function AuthSkeleton({ label, fields = 2 }: { label: string; fields?: number }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-canvas px-4 py-10 text-ink">
      <div aria-hidden className="sl-ambient-bloom pointer-events-none absolute inset-0" />
      <div className="sl-glass-overlay sl-bezel-deco relative w-full max-w-sm overflow-hidden rounded-md p-6">
        <div aria-hidden className="mx-auto mb-4 h-1.5 w-24 border-x-4 border-b-2 border-accent" />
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
