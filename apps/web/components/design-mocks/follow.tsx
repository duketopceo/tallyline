import type {
  FollowCi,
  FollowCiState,
  FollowCore,
  FollowRun,
  FollowUnit,
  FollowUnitState,
  FollowVersions,
} from "@tallyline/types";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  FOLLOW_ERROR_MESSAGE,
  followCi,
  followCiPermission,
  followCore,
  followCoreEmpty,
  followCoreNoRepo,
  followVersions,
  issueDetail,
  MOCK_PROJECT,
  MOCK_REPO,
  PLAN_PATH,
} from "@/lib/design-fixtures";
import { MockFrame } from "./frame";
import {
  duration,
  Glint,
  IdChip,
  Meter,
  minutesAgo,
  PrimaryButton,
  relative,
  SecondaryButton,
  Skeleton,
  StatusBadge,
  type Tone,
} from "./parts";

export type FollowVariant =
  | "default"
  | "loading"
  | "empty"
  | "error"
  | "error-core"
  | "ci-permission"
  | "no-repo";

const UNIT_STATUS: Record<FollowUnitState, [Tone, string]> = {
  triage: ["neutral", "In triage"],
  queued: ["neutral", "Queued"],
  running: ["attention", "Running"],
  in_review: ["attention", "In review"],
  done: ["healthy", "Done"],
  dropped: ["neutral", "Dropped"],
  not_imported: ["neutral", "Not imported"],
  removed_from_plan: ["neutral", "Removed from plan"],
};

const CI_STATUS: Record<FollowCiState, [Tone, string]> = {
  passing: ["healthy", "Passing"],
  failing: ["urgent", "Failing"],
  pending: ["attention", "Pending"],
  "no-checks": ["neutral", "No checks"],
  unavailable: ["neutral", "CI unavailable, permission"],
  error: ["attention", "CI error"],
};

function runStatus(run: FollowRun): [Tone, string] {
  switch (run.status) {
    case "awaitingInput":
      return ["urgent", "Needs input"];
    case "active":
      return ["healthy", "Live"];
    case "pending":
      return minutesAgo(run.startedAt) > 15 ? ["attention", "Stuck"] : ["neutral", "Starting"];
    case "stopping":
      return ["attention", "Stopping"];
    case "complete":
      return ["healthy", "Complete"];
    case "error":
      return ["urgent", "Failed"];
    case "stale":
      return ["attention", "Stale"];
  }
}

function Section({ title, count, children }: { title: string; count?: number | string; children: ReactNode }) {
  return (
    <section aria-label={title} className="border-t border-lining-faint">
      <h2 className="flex h-9 items-center gap-2 px-4 text-body font-medium text-ink">
        {title}
        {count !== undefined ? <span className="font-mono text-xs font-normal tabular-nums text-ink-subtle">{count}</span> : null}
      </h2>
      {children}
    </section>
  );
}

function RowShell({ selected, href, children }: { selected?: boolean; href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={selected ? "true" : undefined}
      className={`flex min-h-9 items-center gap-2 px-4 text-body transition-colors max-[480px]:min-h-11 ${
        selected ? "bg-accent-soft" : "hover:bg-surface-1"
      }`}
    >
      {children}
    </Link>
  );
}

function PanelError({ reason, label }: { reason: string; label: string }) {
  return (
    <div role="alert" className="mx-4 mb-3 border border-lining-bright px-3 py-2">
      <p className="text-body font-medium text-urgent">{label}</p>
      <p className="mt-0.5 text-xs text-ink-subtle">{reason}</p>
      <div className="mt-2">
        <SecondaryButton>Retry</SecondaryButton>
      </div>
    </div>
  );
}

function PanelEmpty({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <div className="px-4 pb-4 text-body text-ink-subtle">
      <p>{message}</p>
      {children}
    </div>
  );
}

function SkeletonRows({ n }: { n: number }) {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex h-9 items-center gap-2 px-4">
          <Skeleton className="w-14" />
          <Skeleton className="w-12" />
          <Skeleton className="flex-1" />
          <Skeleton className="w-10" />
        </div>
      ))}
    </div>
  );
}

function NeedsInput({ run, selected }: { run: FollowRun; selected: boolean }) {
  return (
    <section aria-label="Needs input" className="px-4 pb-3 pt-3">
      <div
        className={`border border-lining-bright px-3 py-2 ${selected ? "bg-accent-soft" : ""}`}
      >
        <div className="flex items-center gap-2">
          <StatusBadge tone="urgent" label="Needs input" />
          <Glint size={12} />
          <span className="min-w-0 truncate text-body text-ink-muted">{run.agentName}</span>
          <IdChip>{run.issueKey}</IdChip>
          <span className="ml-auto shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
            {relative(minutesAgo(run.lastActivityAt))}
          </span>
        </div>
        <p className="mt-2 text-body text-ink">{run.question ?? "Waiting for input"}</p>
        <div className="mt-2">
          <PrimaryButton href={`?sel=run:${run.id}`}>Answer</PrimaryButton>
        </div>
      </div>
    </section>
  );
}

function RunRow({ run, selected }: { run: FollowRun; selected: boolean }) {
  const [tone, label] = runStatus(run);
  return (
    <RowShell href={`?sel=run:${run.id}`} selected={selected}>
      <StatusBadge tone={tone} label={label} />
      <Glint size={12} />
      <span className="hidden shrink-0 text-xs text-ink-muted md:inline">{run.agentName}</span>
      <IdChip>{run.issueKey}</IdChip>
      <span className="min-w-0 flex-1 truncate text-ink" title={run.issueTitle}>
        {run.issueTitle}
      </span>
      <span className="hidden shrink-0 font-mono text-xs tabular-nums text-ink-subtle sm:inline">
        {duration(run.startedAt, run.endedAt)}
      </span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
        {relative(minutesAgo(run.lastActivityAt))}
      </span>
    </RowShell>
  );
}

function RunsPanel({ core, selected }: { core: FollowCore; selected: string }) {
  const isLive = (r: FollowRun) => ["pending", "active", "stopping"].includes(r.status);
  const listed = core.runs
    .filter((r) => r.status !== "awaitingInput")
    .sort((a, b) => Number(isLive(b)) - Number(isLive(a)) || Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt));
  const inPlan = listed.filter((r) => r.planPath);
  const outside = listed.filter((r) => !r.planPath);
  const plan = core.plans[0];
  return (
    <Section title="Runs" count={listed.length}>
      {plan && inPlan.length > 0 ? (
        <div>
          <div className="flex h-8 items-baseline gap-2 px-4 pt-2">
            <span className="shrink-0 text-body font-medium text-ink">{plan.title}</span>
            <span className="min-w-0 truncate font-mono text-micro text-ink-subtle">{plan.path}</span>
          </div>
          {inPlan.map((r) => {
            const unit = plan.units.find((u) => u.id === r.unitId);
            return (
              <div key={r.id}>
                <p className="px-4 pt-1 text-xs text-ink-subtle">
                  <span className="font-mono">{unit?.id}</span> {unit?.title}
                </p>
                <RunRow run={r} selected={selected === r.id} />
              </div>
            );
          })}
        </div>
      ) : null}
      {outside.length > 0 ? (
        <div>
          <p className="flex h-8 items-end px-4 text-body font-medium text-ink">Runs outside a plan</p>
          {outside.map((r) => (
            <RunRow key={r.id} run={r} selected={selected === r.id} />
          ))}
        </div>
      ) : null}
    </Section>
  );
}

function UnitRow({ unit }: { unit: FollowUnit }) {
  const [tone, label] = UNIT_STATUS[unit.state];
  const full = unit.movedTo ? `${label}, moved to ${unit.movedTo}` : label;
  return (
    <RowShell href={`?sel=unit:${encodeURIComponent(PLAN_PATH)}:${unit.id}`}>
      <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-ink-subtle">{unit.id}</span>
      <span className="min-w-0 flex-1 truncate text-ink" title={unit.title}>
        {unit.title}
      </span>
      {unit.liveRunId ? (
        <span className="flex shrink-0 items-center gap-1 text-xs text-healthy">
          <Glint size={12} />
          Live
        </span>
      ) : null}
      <StatusBadge tone={tone} label={full} />
    </RowShell>
  );
}

function PlansPanel({ core }: { core: FollowCore }) {
  const plan = core.plans[0];
  if (!plan) return null;
  return (
    <Section title="Plans" count={plan.units.length}>
      <p className="truncate px-4 pb-1 font-mono text-micro text-ink-subtle">
        {plan.path}{plan.latestImport ? ` @ ${plan.latestImport.sha}` : ""}
      </p>
      {plan.units.map((u) => (
        <UnitRow key={u.id} unit={u} />
      ))}
    </Section>
  );
}

function CiCell({ state, asOf, noRepo }: { state: FollowCiState | null; asOf: string | null; noRepo: boolean }) {
  if (noRepo) return <StatusBadge tone="neutral" label="No repo bound" />;
  if (!state) return <Skeleton className="w-16" />;
  const [tone, label] = CI_STATUS[state];
  return <StatusBadge tone={tone} label={asOf ? `${label} as of ${asOf}` : label} />;
}

function PullRequestsPanel({ core, ci, noRepo }: { core: FollowCore; ci: FollowCi | null; noRepo: boolean }) {
  return (
    <Section title="Pull requests" count={core.pullRequests.length}>
      {core.pullRequests.map((pr) => {
        const row = ci?.items.find((p) => p.repo === pr.repo && p.number === pr.number);
        return (
          <RowShell key={pr.number} href={`?sel=pr:${encodeURIComponent(`${pr.repo}#${pr.number}`)}`}>
            <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">#{pr.number}</span>
            <span className="min-w-0 flex-1 truncate text-ink" title={pr.title}>
              {pr.title}
            </span>
            {pr.state === "merged" ? <span className="shrink-0 text-xs text-ink-subtle">Merged</span> : null}
            <CiCell state={row?.state ?? null} asOf={row?.asOf ?? null} noRepo={noRepo} />
          </RowShell>
        );
      })}
    </Section>
  );
}

function RoadmapPanel({ core }: { core: FollowCore }) {
  const current = core.milestones.find((m) => m.progress.done < m.progress.total) ?? core.milestones[0];
  const next = core.milestones.find((m) => m !== current && m.progress.done < m.progress.total);
  if (!current) return null;
  return (
    <Section title="Roadmap phase">
      <div className="px-4 pb-3">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-body text-ink">{current.title}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
            {current.progress.done}/{current.progress.total}
          </span>
        </div>
        <div className="mt-2">
          <Meter done={current.progress.done} total={current.progress.total} />
        </div>
        {next ? (
          <p className="mt-2 truncate text-xs text-ink-subtle">
            Next: {next.title}
            {next.targetDate ? ` (${next.targetDate})` : ""}
          </p>
        ) : null}
      </div>
    </Section>
  );
}

function VersionsPanel({ versions }: { versions: FollowVersions }) {
  const lead = versions.items.filter((v) => v.series === "v");
  const other = versions.items.filter((v) => v.series !== "v");
  return (
    <Section title="Versions" count={versions.items.length}>
      {lead.map((v) => (
        <div key={v.tag} className="flex min-h-9 items-center gap-2 px-4 text-body">
          <span className="w-16 shrink-0 font-mono text-xs tabular-nums text-ink">{v.tag}</span>
          <span className="min-w-0 flex-1 truncate text-ink-subtle" title={v.notes}>
            {v.notes}
          </span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
            {v.publishedAt ? relative(minutesAgo(v.publishedAt)) : ""}
          </span>
        </div>
      ))}
      {other.length > 0 ? (
        <>
          <p className="flex h-8 items-end px-4 text-xs text-ink-subtle">Other series</p>
          {other.map((v) => (
            <div key={v.tag} className="flex min-h-9 items-center gap-2 px-4 text-body">
              <span className="w-16 shrink-0 font-mono text-xs tabular-nums text-ink-muted">{v.tag}</span>
              <span className="min-w-0 flex-1 truncate text-ink-subtle">{v.notes}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">
                {v.publishedAt ? relative(minutesAgo(v.publishedAt)) : ""}
              </span>
            </div>
          ))}
        </>
      ) : null}
    </Section>
  );
}

function Toolbar({ stale }: { stale: boolean }) {
  return (
    <div className="ml-auto flex shrink-0 items-center gap-3 text-xs">
      <StatusBadge tone={stale ? "attention" : "healthy"} label={stale ? "Reconnecting" : "Live"} />
      <span className="hidden font-mono tabular-nums text-ink-subtle sm:inline" title="12:04:18">
        {stale ? "Updated 6m ago" : "Updated 12s ago"}
      </span>
      <SecondaryButton>Refresh</SecondaryButton>
    </div>
  );
}

const TABS = ["Follow", "Issues", "Board", "Roadmap", "Settings"] as const;

function FollowHeader({ stale }: { stale: boolean }) {
  return (
    <div className="sticky top-0 z-10 shrink-0 border-b border-lining-faint bg-canvas">
      <div className="flex min-h-10 min-w-0 items-center gap-3 px-4">
        <h1 className="shrink-0 text-headline font-semibold text-ink">{MOCK_PROJECT.name}</h1>
        <span className="hidden min-w-0 truncate font-mono text-xs text-ink-subtle md:inline">{MOCK_REPO}</span>
        <Toolbar stale={stale} />
      </div>
      <nav aria-label="Project" className="flex h-8 items-end gap-4 px-4">
        {TABS.map((t) => (
          <a
            key={t}
            href="#"
            aria-current={t === "Follow" ? "page" : undefined}
            className={`flex h-8 items-center max-[480px]:h-11 border-b-2 text-body transition-colors ${
              t === "Follow" ? "border-accent text-ink" : "border-transparent text-ink-subtle hover:text-ink"
            }`}
          >
            {t}
          </a>
        ))}
      </nav>
    </div>
  );
}

function RunDetail({ run }: { run: FollowRun }) {
  const [tone, label] = runStatus(run);
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone} label={label} />
        <Glint size={16} />
        <span className="text-body text-ink-muted">{run.agentName}</span>
        <IdChip>{run.issueKey}</IdChip>
        <span className="ml-auto font-mono text-xs tabular-nums text-ink-subtle">
          {duration(run.startedAt, run.endedAt)}
        </span>
      </div>
      <h2 className="mt-3 text-title font-medium text-ink">{run.issueTitle}</h2>
      <p className="mt-1 truncate font-mono text-xs text-ink-subtle">
        {PLAN_PATH} {run.unitId}
      </p>
      <ol className="mt-4 border-t border-lining-faint">
        {issueDetail.timeline.map((t, i) => (
          <li key={i} className="flex gap-3 border-b border-lining-faint py-2 text-body">
            <span className="w-14 shrink-0 font-mono text-xs tabular-nums text-ink-subtle">{relative(t.minutesAgo)}</span>
            <span className="min-w-0 text-ink-muted">{t.text}</span>
          </li>
        ))}
      </ol>
      {run.question ? (
        <div className="mt-4 border border-lining-bright px-3 py-3">
          <p className="text-body font-medium text-ink">{run.question}</p>
          <label className="sr-only" htmlFor="answer">
            Your answer
          </label>
          <textarea
            id="answer"
            rows={3}
            defaultValue="Keep failed rows for 30 days."
            className="mt-2 w-full resize-none rounded-sm border border-lining-strong bg-surface-1 px-2.5 py-1.5 text-body text-ink"
          />
          <div className="mt-2 flex items-center gap-3">
            <PrimaryButton>Send answer</PrimaryButton>
            <span className="font-mono text-micro text-ink-subtle">Cmd+Enter</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ProjectSummary({ core, versions }: { core: FollowCore; versions: FollowVersions }) {
  const units = core.plans.flatMap((p) => p.units);
  const by = (s: FollowUnitState) => units.filter((u) => u.state === s).length;
  const rows: [string, string][] = [
    ["Plans", String(core.plans.length)],
    ["Units", String(units.length)],
    ["Done", String(by("done"))],
    ["Running or in review", String(by("running") + by("in_review"))],
    ["Queued", String(by("queued"))],
    ["Last release", versions.items[0]?.tag ?? "None yet"],
  ];
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4">
      <h2 className="text-title font-medium text-ink">Project summary</h2>
      <p className="mt-1 text-body text-ink-subtle">No run is live or waiting. Select a row to see it here.</p>
      <dl className="mt-4 border-t border-lining-faint">
        {rows.map(([k, v]) => (
          <div key={k} className="flex h-9 items-center justify-between border-b border-lining-faint text-body">
            <dt className="text-ink-subtle">{k}</dt>
            <dd className="font-mono tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading run" className="mx-auto w-full max-w-[720px] animate-pulse px-4 py-4">
      <Skeleton className="w-40" />
      <Skeleton className="mt-4 h-3 w-2/3" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="mt-3 flex gap-3 border-b border-lining-faint pb-3">
          <Skeleton className="w-14" />
          <Skeleton className="flex-1" />
        </div>
      ))}
    </div>
  );
}

const NEEDS_INPUT_RUN = followCore.runs[0]!;

function MasterColumn({ variant }: { variant: FollowVariant }) {
  const loading = variant === "loading";
  const empty = variant === "empty";
  const noRepo = variant === "no-repo";
  const coreFailed = variant === "error-core";
  const stale = variant === "error";
  const core = empty ? followCoreEmpty : noRepo ? followCoreNoRepo : followCore;
  const pinned = core.runs.find((r) => r.status === "awaitingInput");
  const ci = variant === "ci-permission" ? followCiPermission : followCi;
  const ciForRows: FollowCi | null = loading ? null : stale ? { ...followCi, items: followCi.items.map((p, i) => (i === 0 ? { ...p, state: "error" as const } : p)) } : ci;
  const coreError = { label: "Could not load this panel", reason: FOLLOW_ERROR_MESSAGE };

  return (
    <div className="min-w-0 pb-6">
      {stale ? (
        <div role="alert" className="mx-4 mt-3 flex items-center gap-3 border border-lining-bright px-3 py-2">
          <span className="min-w-0 flex-1 text-body text-ink">Couldn&apos;t refresh. Showing data from 12:04.</span>
          <SecondaryButton>Retry</SecondaryButton>
        </div>
      ) : null}

      {loading ? (
        <>
          <Section title="Needs input"><SkeletonRows n={1} /></Section>
          <Section title="Runs"><SkeletonRows n={4} /></Section>
          <Section title="Plans"><SkeletonRows n={6} /></Section>
          <Section title="Pull requests"><SkeletonRows n={3} /></Section>
          <Section title="Roadmap phase">
            <div role="status" aria-label="Loading" className="animate-pulse space-y-2 px-4 pb-3">
              <Skeleton className="w-3/4" />
              <Skeleton className="h-1 w-full" />
              <Skeleton className="w-1/2" />
            </div>
          </Section>
          <Section title="Versions"><SkeletonRows n={3} /></Section>
        </>
      ) : coreFailed ? (
        <>
          <Section title="Runs"><PanelError {...coreError} /></Section>
          <Section title="Plans"><PanelError {...coreError} /></Section>
          <Section title="Pull requests"><PanelError {...coreError} /></Section>
          <Section title="Roadmap phase"><PanelError {...coreError} /></Section>
          <VersionsPanel versions={followVersions} />
        </>
      ) : empty ? (
        <>
          <Section title="Runs" count={0}>
            <PanelEmpty message="No agent runs on this project in the last 24 hours.">
              <p className="mt-1 text-xs">Assign an issue to an agent to start a run.</p>
              <div className="mt-2"><SecondaryButton href="/issues">Open issues</SecondaryButton></div>
            </PanelEmpty>
          </Section>
          <Section title="Plans" count={0}>
            <PanelEmpty message="No plan imported for this project.">
              <p className="mt-1 text-xs">
                Import a ce-plan document with{" "}
                <code className="break-words font-mono">tallyline import-plan &lt;path&gt; --project &lt;name&gt; --scope &lt;SCOPE&gt;</code>{" "}
                or the <code className="font-mono">import_plan</code> MCP tool.
              </p>
            </PanelEmpty>
          </Section>
          <Section title="Pull requests" count={0}>
            <PanelEmpty message="No pull requests linked to this project's runs.">
              <p className="mt-1 text-xs">A PR appears when a run opens one or a PR link is added to an issue.</p>
            </PanelEmpty>
          </Section>
          <Section title="Roadmap phase">
            <PanelEmpty message="No milestones yet.">
              <p className="mt-1 text-xs">Phases in an imported plan become milestones.</p>
              <div className="mt-2"><SecondaryButton href="/roadmap">Open roadmap</SecondaryButton></div>
            </PanelEmpty>
          </Section>
          <Section title="Versions" count={0}>
            <PanelEmpty message="No releases or tags yet." />
          </Section>
        </>
      ) : (
        <>
          {pinned ? <NeedsInput run={pinned} selected /> : null}
          <RunsPanel core={core} selected={NEEDS_INPUT_RUN.id} />
          <PlansPanel core={core} />
          <PullRequestsPanel core={core} ci={ciForRows} noRepo={noRepo} />
          <RoadmapPanel core={core} />
          {noRepo ? (
            <Section title="CI and versions">
              <PanelEmpty message="No repo is bound to this project.">
                <div className="mt-2"><PrimaryButton href="/settings/integrations">Bind a repo</PrimaryButton></div>
              </PanelEmpty>
            </Section>
          ) : stale ? (
            <Section title="Versions">
              <PanelError label="Could not load versions" reason="GitHub did not answer. The other panels are unaffected." />
            </Section>
          ) : (
            <VersionsPanel versions={followVersions} />
          )}
        </>
      )}
    </div>
  );
}

export function FollowScreen({ variant }: { variant: FollowVariant }) {
  const detail =
    variant === "loading" ? (
      <DetailSkeleton />
    ) : variant === "empty" || variant === "error-core" ? (
      <ProjectSummary core={variant === "empty" ? followCoreEmpty : followCore} versions={variant === "empty" ? { ...followVersions, items: [] } : followVersions} />
    ) : (
      <RunDetail run={NEEDS_INPUT_RUN} />
    );
  return (
    <MockFrame current="follow" projectId={MOCK_PROJECT.id} title={MOCK_PROJECT.name}>
      <FollowHeader stale={variant === "error"} />
      <div className="min-h-0 flex-1 lg:grid lg:grid-cols-[440px_minmax(0,1fr)]">
        <div className="h-full overflow-y-auto scroll-quiet lg:border-r lg:border-lining-faint">
          <MasterColumn variant={variant} />
        </div>
        <div className="hidden h-full overflow-y-auto scroll-quiet lg:block">{detail}</div>
      </div>
    </MockFrame>
  );
}

/** Below 480 px selection pushes a route: the run detail on its own page with a Back row. */
export function FollowDetailScreen() {
  return (
    <MockFrame current="follow" projectId={MOCK_PROJECT.id} title={NEEDS_INPUT_RUN.issueKey}>
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-lining-faint px-4">
        <a href="#" className="text-body text-accent">Follow</a>
        <h1 className="min-w-0 truncate font-mono text-xs text-ink-subtle">{NEEDS_INPUT_RUN.issueKey} ?sel=run:{NEEDS_INPUT_RUN.id}</h1>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-quiet">
        <RunDetail run={NEEDS_INPUT_RUN} />
      </div>
    </MockFrame>
  );
}
