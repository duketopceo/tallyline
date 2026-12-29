import { Skeleton, SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";
import { ProjectTabs } from "./project-tabs";

// The Follow screen's shape before any panel has loaded: the real header, then the panels' skeleton
// rows in the master column (Needs input 1, Runs 4, Plans 6, Pull requests 3, Versions 3).
const PANELS: [string, number][] = [
  ["Needs input", 1],
  ["Runs", 4],
  ["Plans", 6],
  ["Pull requests", 3],
  ["Roadmap phase", 2],
  ["Versions", 3],
];

export function FollowSkeleton({ name, projectId, canAdmin }: { name: string | null; projectId: string | null; canAdmin: boolean }) {
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="sl-glass-chrome sticky top-0 z-20 shrink-0 border-b border-[var(--sl-gold-hairline)]">
        <div className="flex min-h-10 min-w-0 items-center gap-3 px-4">
          {name ? <h1 className="shrink-0 font-display text-headline font-semibold text-ink">{name}</h1> : <Skeleton width="10rem" />}
        </div>
        {projectId ? <ProjectTabs projectId={projectId} current="follow" canAdmin={canAdmin} /> : <div className="h-8" />}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[440px_minmax(0,1fr)]">
        <SkeletonRegion label="Loading the project">
          <div className="min-w-0 pb-6 lg:border-r lg:border-lining-faint">
            {PANELS.map(([title, rows]) => (
              <div key={title} className="mx-4 pb-2">
                <p className="flex min-h-7 items-center border-t border-lining-faint pt-3 text-body font-semibold text-ink">{title}</p>
                <SkeletonRows rows={rows} columns={["3.5rem", "3rem", "fill", "2.5rem"]} />
              </div>
            ))}
          </div>
        </SkeletonRegion>
      </div>
    </main>
  );
}
