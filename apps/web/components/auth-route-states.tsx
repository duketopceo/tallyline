import { Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";
import { AuthShell } from "@/components/account/auth-shell";

// Route states for the signed-out (auth) pages. These pages sit outside the (app) shell, so nothing
// here may use the shell's providers: only the kit, the root telemetry reporter and plain markup.

export function AuthSkeleton({ label, fields = 2 }: { label: string; fields?: number }) {
  return (
    <AuthShell title={label}>
      <SkeletonRegion label={label}>
        <div className="space-y-4">
          {Array.from({ length: fields }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton width="4rem" />
              <Skeleton shape="block" height="2rem" />
            </div>
          ))}
          <Skeleton shape="block" height="2rem" />
        </div>
      </SkeletonRegion>
    </AuthShell>
  );
}
