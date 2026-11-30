import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ProjectTabs } from "@/components/follow/project-tabs";
import { ProjectErrors } from "@/components/project-errors";
import { ProjectUpdateComposer } from "@/components/project-updates";
import { RelativeTime, Sparkle } from "@/components/primitives";
import type { RoadmapProject } from "@/components/roadmap-client";
import { getActorDirectory } from "@/lib/actors";
import { api, type Me } from "@/lib/api";
import type { ErrorHealth } from "@/lib/glitchtip-errors";
import { Markdown } from "@/lib/markdown";
import { HEALTH_META, updateAuthor, type ProjectUpdate } from "@/lib/project-updates";

const LINK = "text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

// The full status feed and error health of a project: the secondary view the Follow screen's Roadmap
// phase panel links to. Dated health notes newest first, with the composer.
export default async function ProjectUpdatesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await api<Me>("/v1/auth/me");
  if (!me.data) return <main className="p-8 text-sm text-ink-subtle">Not signed in.</main>;
  const base = `/v1/workspaces/${me.data.workspaceSlug}`;
  const role = me.data.memberships.find((m) => m.workspaceSlug === me.data!.workspaceSlug)?.role;
  const canAdmin = role === "owner" || role === "admin";
  const [projectsRes, updatesRes, errorsRes, directory] = await Promise.all([
    api<{ projects?: RoadmapProject[] }>(`${base}/projects`),
    api<{ updates?: ProjectUpdate[] }>(`${base}/projects/${encodeURIComponent(id)}/updates?limit=50`),
    api<{ errors?: ErrorHealth }>(`${base}/projects/${encodeURIComponent(id)}/glitchtip`),
    getActorDirectory(me.data.workspaceSlug),
  ]);
  if (!projectsRes.ok) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <PageHeader title="Project" />
        <div className="p-4"><ErrorState title="The project did not load" detail="The API did not answer. Nothing was changed." actionLabel="Retry" actionHref={`/projects/${encodeURIComponent(id)}/updates`} /></div>
      </main>
    );
  }
  const project = projectsRes.data?.projects?.find((p) => p.id === id);
  if (!project || updatesRes.status === 404) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <PageHeader title="Project not found" />
        <EmptyState title="No such project" detail="It may have been deleted, or it belongs to another workspace." />
        <p className="px-4 text-body"><Link href="/overview" className={LINK}>Back to the overview</Link></p>
      </main>
    );
  }
  const updates = updatesRes.data?.updates ?? [];
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-lining-faint bg-canvas">
        <div className="flex min-h-10 min-w-0 items-center gap-3 px-4">
          <h1 className="shrink-0 text-headline font-semibold text-ink">{project.name}</h1>
          <span className="text-xs text-ink-subtle">Updates and errors</span>
          <Link href={`/projects/${encodeURIComponent(project.id)}`} className={`ml-auto text-xs ${LINK}`}>Back to Follow</Link>
        </div>
        <ProjectTabs projectId={project.id} current={null} canAdmin={canAdmin} />
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col gap-4 overflow-y-auto p-4">
        <ProjectErrors projectId={project.id} health={errorsRes.data?.errors ?? null} canAdmin={canAdmin} />
        <ProjectUpdateComposer projectId={project.id} />
        <section aria-labelledby="updates-heading" className="border-t border-lining-faint pt-3">
          <h2 id="updates-heading" className="text-body font-semibold text-ink">Status updates</h2>
          {!updatesRes.ok ? (
            <ErrorState title="Updates did not load" detail="The API did not answer. Nothing was changed." actionLabel="Retry" actionHref={`/projects/${encodeURIComponent(project.id)}/updates`} />
          ) : updates.length === 0 ? (
            <EmptyState title="No status updates yet" detail="Post the first one above. Draft from activity fills it in from the event log." />
          ) : (
            <ol>
              {updates.map((u) => {
                const meta = HEALTH_META[u.health];
                const author = updateAuthor(u, directory);
                return (
                  <li key={u.id} data-update-id={u.id} className="border-b border-lining-faint py-3">
                    <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${meta.text}`}>
                        <span aria-hidden="true" className={`inline-block size-2 rounded-full ${meta.dot}`} />
                        {meta.label}
                      </span>
                      <span className="text-ink-muted">
                        {author.name}
                        {author.isAgent ? <span className="ml-1.5 inline-flex items-center gap-1 align-middle"><Sparkle size={12} label="agent" /><span className="font-mono text-micro text-ink-subtle">agent</span></span> : null}
                      </span>
                      <span className="ml-auto font-mono tabular-nums"><RelativeTime iso={u.createdAt} /></span>
                    </div>
                    <div className="text-body leading-relaxed text-ink-muted"><Markdown source={u.body} /></div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
