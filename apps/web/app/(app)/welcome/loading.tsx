import { Skeleton, SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";
import { HeaderSkeleton } from "@/components/app/skeletons";

export default function Loading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <HeaderSkeleton title="Welcome" />
      <div className="mx-auto w-full max-w-2xl p-4">
        <SkeletonRegion label="Loading the setup checklist">
          <div className="mb-4 space-y-2">
            <Skeleton width="40%" height="16px" />
            <Skeleton width="80%" />
          </div>
          <div className="border-y border-lining-faint">
            <SkeletonRows rows={6} columns={["16px", "fill", "64px"]} density="comfortable" />
          </div>
        </SkeletonRegion>
      </div>
    </div>
  );
}
