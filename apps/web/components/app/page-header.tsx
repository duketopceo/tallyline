import type { ReactNode } from "react";
import { ProjectIcon } from "@/components/project-icon";

export function PageHeader({ title, count, hint, logo, children }: { title: string; count?: number | undefined; hint?: string | undefined; logo?: { name: string; iconUrl?: string | null } | undefined; children?: ReactNode }) {
  return (
    <header className="sl-glass-chrome sticky top-0 z-20 flex min-h-[4.5rem] shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--sl-gold-hairline)] px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        {logo && <ProjectIcon name={logo.name} iconUrl={logo.iconUrl} size={20} />}
        <div className="min-w-0">
          <h1 title={title} className="truncate font-display text-2xl font-semibold leading-tight tracking-tight">{title}</h1>
          {(count !== undefined || hint) && (
            <p className="mt-0.5 text-xs tabular-nums text-ink-subtle">
              {count !== undefined ? count : null}
              {count !== undefined && hint ? " " : ""}
              {hint ?? ""}
            </p>
          )}
        </div>
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
