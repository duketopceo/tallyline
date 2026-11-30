import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { FollowScreen } from "@/components/follow/follow-screen";
import { FollowSkeleton } from "@/components/follow/follow-skeleton";
import type { RoadmapProject } from "@/components/roadmap-client";
import { api, type Me } from "@/lib/api";

// The project landing page is the Follow screen. The server renders the project header only
// (KTD10): every panel loads on the client through its own BFF route.
export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await api<Me>("/v1/auth/me");
  if (!me.data) return <main className="p-8 text-sm text-ink-subtle">Not signed in.</main>;
  const { workspaceSlug, memberships } = me.data;
  const role = memberships.find((m) => m.workspaceSlug === workspaceSlug)?.role;
  const canAdmin = role === "owner" || role === "admin";
  const projectsRes = await api<{ projects?: RoadmapProject[] }>(`/v1/workspaces/${workspaceSlug}/projects`);
  if (!projectsRes.ok) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <PageHeader title="Project" />
        <div className="p-4"><ErrorState title="The project did not load" detail="The API did not answer. Nothing was changed." actionLabel="Retry" actionHref={`/projects/${encodeURIComponent(id)}`} /></div>
      </main>
    );
  }
  const project = projectsRes.data?.projects?.find((p) => p.id === id);
  if (!project) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <PageHeader title="Project not found" />
        <EmptyState title="No such project" detail="It may have been deleted, or it belongs to another workspace." />
        <p className="px-4 text-body"><Link href="/overview" className="text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">Back to the overview</Link></p>
      </main>
    );
  }
  return (
    <Suspense fallback={<FollowSkeleton name={project.name} projectId={project.id} canAdmin={canAdmin} />}>
      <FollowScreen projectId={project.id} projectName={project.name} canAdmin={canAdmin} />
    </Suspense>
  );
}
