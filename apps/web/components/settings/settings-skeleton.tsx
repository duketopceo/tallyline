import { Skeleton, SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";

export type SettingsSkeletonVariant = "form" | "list" | "stats";

function Header({ title }: { title: string }) {
  return (
    <header className="sl-glass-chrome sticky top-0 z-20 flex min-h-[4.5rem] shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-lining-faint px-5 py-3.5">
      <h1 className="min-w-0 truncate font-display text-2xl font-semibold leading-tight tracking-tight" title={title}>{title}</h1>
    </header>
  );
}

function FormFields({ fields }: { fields: number }) {
  return (
    <div className="max-w-xl space-y-5 px-4 py-4">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton width="6rem" />
          <Skeleton shape="block" height="2rem" />
        </div>
      ))}
      <Skeleton shape="block" width="5rem" height="2rem" />
    </div>
  );
}

// Matches the settings page it stands in for: the real header, then form-field rows, list rows,
// or a stat grid with a chart band. Nothing animates at rest and nothing shifts when data lands.
export function SettingsSkeleton({ title, variant = "form" }: { title: string; variant?: SettingsSkeletonVariant }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <Header title={title} />
      <SkeletonRegion label={`Loading ${title}`}>
        {variant === "form" ? <FormFields fields={3} /> : null}
        {variant === "list" ? (
          <div className="px-4 py-2">
            <SkeletonRows rows={8} columns={["fill", "8rem", "4rem"]} />
          </div>
        ) : null}
        {variant === "stats" ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="space-y-2 border-b border-lining-faint px-4 py-3">
                  <Skeleton width="50%" />
                  <Skeleton width="3rem" height="1.25rem" />
                  <Skeleton height="0.25rem" />
                </div>
              ))}
            </div>
            <div className="px-4 py-4">
              <Skeleton shape="block" height="10rem" />
            </div>
          </>
        ) : null}
      </SkeletonRegion>
    </div>
  );
}
