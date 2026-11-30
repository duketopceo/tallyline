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
          className={`flex h-8 items-center border-b-2 text-body transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent max-[480px]:h-11 ${
            t.id === current ? "border-accent text-ink" : "border-transparent text-ink-subtle hover:text-ink"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
