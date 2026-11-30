import { Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";

export default function Loading() {
  return (
    <main className="min-h-screen bg-canvas px-6 py-16">
      <div className="mx-auto max-w-6xl">
        <SkeletonRegion label="Loading">
          <Skeleton width="40%" height="1.5rem" />
          <div className="mt-6 space-y-2">
            <Skeleton width="65%" />
            <Skeleton width="50%" />
          </div>
          <Skeleton shape="block" height="12rem" className="mt-10" />
        </SkeletonRegion>
      </div>
    </main>
  );
}
