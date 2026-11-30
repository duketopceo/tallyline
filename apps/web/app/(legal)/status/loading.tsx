import { Skeleton, SkeletonRegion } from "@tallyline/silver-lining/react";

export default function Loading() {
  return (
    <article className="max-w-[72ch]">
      <h1 className="text-2xl font-semibold tracking-tight">Status</h1>
      <SkeletonRegion label="Checking status">
        <div className="mt-2">
          <Skeleton width="12rem" />
        </div>
        <div className="mt-6 space-y-2">
          <Skeleton width="70%" />
          <Skeleton shape="block" height="3.5rem" className="mt-4" />
        </div>
      </SkeletonRegion>
    </article>
  );
}
