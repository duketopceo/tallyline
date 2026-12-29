import Link from "next/link";
import { projectTabs, type ProjectTab } from "@/lib/follow";

/** One row of text tabs. They are links, so each has a URL and survives reload. */
export function ProjectTabs({ projectId, current, canAdmin }: { projectId: string; current: ProjectTab["id"] | null; canAdmin: boolean }) {
  return (
    <nav aria-label="Project" className="flex h-8 items-end gap-4 px-4 max-[480px]:h-11">
      {projectTabs(projectId, canAdmin).map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === current ? "page" : undefined}
          className={`relative flex h-8 items-center text-body transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-[480px]:h-11 ${
            t.id === current ? "text-ink" : "text-ink-subtle hover:text-ink"
          }`}
        >
          {t.label}
          {t.id === current ? (
            <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0">
              <span className="sl-sheen-gold absolute inset-x-0 bottom-0 h-0.5 rounded-pill bg-accent" />
              <span className="absolute inset-x-[-2px] bottom-0 h-1.5 rounded-pill bg-accent/20" />
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
