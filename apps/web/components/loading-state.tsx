import { SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";

// Loading is a skeleton region, never a spinner (DESIGN.md States). `label` names the
// busy region for assistive tech.
export function LoadingState({ label }: { label: string }) {
  return (
    <div className="flex-1 p-3">
      <SkeletonRegion label={label}>
        <SkeletonRows rows={4} columns={["72%", "20%"]} />
      </SkeletonRegion>
    </div>
  );
}
