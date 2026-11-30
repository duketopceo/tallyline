import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import type { RoadmapCycle, RoadmapMilestone, RoadmapProject, RoadmapTeam } from "@/components/roadmap-client";
import { PushLoader, RoadmapLoader } from "@/components/roadmap-loader";
import { ErrorState } from "@/components/error-state";
import { api, type Me } from "@/lib/api";
import { EMPTY_SUMMARY, type RoadmapSummary } from "@/lib/roadmap-pulse";

export default async function RoadmapPage({
  searchParams,
}: {
  searchParams: Promise<{ push?: string; project?: string }>;
}) {
  const { push, project: focusId } = await searchParams;
  const me = await api<Me>("/v1/auth/me");
  if (!me.data) return <main className="p-8 text-sm text-ink-subtle">Not signed in.</main>;
  const slug = me.data.workspaceSlug;
  // exact counts come from the roadmap summary, not a capped issue list
  const [projectsRes, cyclesRes, teamsRes, milestonesRes, summaryRes] = await Promise.all([
    api<{ projects?: RoadmapProject[] }>(`/v1/workspaces/${slug}/projects`),
    api<{ cycles?: RoadmapCycle[] }>(`/v1/workspaces/${slug}/cycles`),
    api<{ teams?: RoadmapTeam[] }>(`/v1/workspaces/${slug}/teams`),
    api<{ milestones?: RoadmapMilestone[] }>(`/v1/workspaces/${slug}/milestones`),
    api<RoadmapSummary>(`/v1/workspaces/${slug}/roadmap/summary`),
  ]);
  if (!projectsRes.ok) {
    return (
      <main className="flex min-h-0 flex-1 flex-col">
        <PageHeader title="Roadmap" />
        <div className="p-4"><ErrorState title="The roadmap did not load" detail="The API did not answer. Nothing was changed." actionLabel="Retry" actionHref="/roadmap" /></div>
      </main>
    );
  }
  const summary = summaryRes.data ?? EMPTY_SUMMARY;
  // `?project=<id>` (the project tab) narrows the roadmap to that project's milestones
  const allProjects = projectsRes.data?.projects ?? [];
  const focus = focusId ? allProjects.find((p) => p.id === focusId) : undefined;
  const projects = focus ? [focus] : allProjects;
  const milestones = (milestonesRes.data?.milestones ?? []).filter((m) => !focus || m.projectId === focus.id);
  if (push === "1") {
    return (
      <PushLoader
        summary={summary}
        projects={projects}
        milestones={milestones}
      />
    );
  }
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <PageHeader title={focus ? `Roadmap: ${focus.name}` : "Roadmap"} count={projects.length} hint={`projects, ${cyclesRes.data?.cycles?.length ?? 0} cycles`}>
        {focus ? <Link href="/roadmap" className="text-xs text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">All projects</Link> : null}
      </PageHeader>
      <RoadmapLoader
        projects={projects}
        cycles={cyclesRes.data?.cycles ?? []}
        teams={teamsRes.data?.teams ?? []}
        milestones={milestones}
        summary={summary}
      />
    </main>
  );
}
