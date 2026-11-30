import { SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";
import { HeaderSkeleton } from "@/components/app/skeletons";

export default function Loading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <HeaderSkeleton title="Support" />
      <div className="min-h-0 flex-1 overflow-hidden">
        <SkeletonRegion label="Loading support reports">
          <SkeletonRows rows={10} columns={["16px", "72px", "fill", "96px", "56px"]} />
        </SkeletonRegion>
      </div>
    </div>
  );
}
