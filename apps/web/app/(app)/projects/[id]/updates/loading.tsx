import { Skeleton, SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";

export default function Loading() {
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-lining-faint bg-canvas">
        <div className="flex min-h-10 min-w-0 items-center gap-3 px-4">
          <Skeleton width="10rem" />
        </div>
        <div className="h-8" />
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col gap-4 overflow-hidden p-4">
        <SkeletonRegion label="Loading project updates">
          <Skeleton shape="block" height="5rem" />
          <div className="mt-4 border-t border-lining-faint pt-3">
            <p className="text-body font-semibold text-ink">Status updates</p>
            <SkeletonRows rows={4} columns={["fill", "5rem"]} density="comfortable" />
          </div>
        </SkeletonRegion>
      </div>
    </main>
  );
}
