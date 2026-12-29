"use client";

import type { FollowCore, FollowRun } from "@tallyline/types";
import { Button, ButtonLink } from "@tallyline/silver-lining/react";
import { absTime, durationText, groupRuns, relTime, runStatus, selKey, type Sel } from "@/lib/follow";
import { Glint, IdChip, StatusBadge } from "./atoms";
import type { PanelData } from "./use-panel";
import { FollowRow, Panel, PanelEmpty, PanelError, PanelSkeleton, type RowNav } from "./panel";

const runSel = (r: FollowRun): Sel => ({ kind: "run", id: r.id });

/** The single attention pattern: pinned above every panel, with the question and the Answer action. */
export function NeedsInput({ core, nav }: { core: PanelData<FollowCore>; nav: RowNav }) {
  if (core.status === "loading") {
    return (
      <Panel id="needs-input" title="Needs input">
        <PanelSkeleton rows={1} label="Loading runs that need input" />
      </Panel>
    );
  }
  const pinned = core.data ? groupRuns(core.data).pinned : [];
  if (pinned.length === 0) return null;
  return (
    <div data-follow-panel="needs-input" className="mx-4 pb-3 pt-3">
      <section aria-label="Needs input" className="flex flex-col gap-2">
        {pinned.map((run, i) => {
          const sel = runSel(run);
          const key = selKey(sel);
          const selected = nav.selectedKey === key;
          return (
            <div
              key={run.id}
              className={`border border-lining-faint border-l-2 border-t-2 border-l-attention border-t-accent bg-surface-1 px-3 py-2 ${
                selected ? "bg-surface-2" : ""
              }`}
            >
              <div className="flex items-center gap-2">
                <StatusBadge tone="urgent" label="Needs input" />
                <Glint size={12} />
                <span className="min-w-0 truncate text-body text-ink-muted">{run.agentName}</span>
                <IdChip>{run.issueKey}</IdChip>
                <span className="ml-auto shrink-0 font-mono text-xs tabular-nums text-ink-subtle" title={absTime(run.lastActivityAt)}>
                  {relTime(run.lastActivityAt, nav.now)}
                </span>
              </div>
              <p className="mt-2 text-body text-ink">{run.question ?? "Waiting for input"}</p>
              <div className="mt-2">
                <Button
                  variant="primary"
                  data-follow-row={key}
                  data-follow-row-panel="needs-input"
                  tabIndex={nav.tabKey("needs-input", i === 0 ? key : null) === key ? 0 : -1}
                  onClick={() => nav.select(sel, { answer: true })}
                >
                  Answer
                </Button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function RunRow({ run, nav, firstKey }: { run: FollowRun; nav: RowNav; firstKey: string | null }) {
  const [tone, label] = runStatus(run);
  return (
    <FollowRow nav={nav} panel="runs" sel={runSel(run)} firstKey={firstKey}>
      <StatusBadge tone={tone} label={label} />
      <Glint size={12} />
      <span className="hidden shrink-0 text-xs text-ink-muted md:inline">{run.agentName}</span>
      <IdChip>{run.issueKey}</IdChip>
      <span className="min-w-0 flex-1 truncate text-ink" title={run.issueTitle}>
        {run.issueTitle}
      </span>
      <span className="hidden shrink-0 font-mono text-xs tabular-nums text-ink-subtle sm:inline">{durationText(run.startedAt, run.endedAt, nav.now)}</span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle" title={absTime(run.lastActivityAt)}>
        {relTime(run.lastActivityAt, nav.now)}
      </span>
    </FollowRow>
  );
}

export function RunsPanel({ core, nav, projectId }: { core: PanelData<FollowCore>; nav: RowNav; projectId: string }) {
  if (core.status === "loading") {
    return (
      <Panel id="runs" title="Runs">
        <PanelSkeleton rows={4} label="Loading runs" />
      </Panel>
    );
  }
  if (core.status === "error" || !core.data) {
    return (
      <Panel id="runs" title="Runs">
        <PanelError title="Runs did not load" reason={core.error ?? "The server could not be reached."} onRetry={core.reload} retrying={core.busy} />
      </Panel>
    );
  }
  const grouping = groupRuns(core.data);
  const firstRun = grouping.groups[0]?.units[0]?.runs[0];
  const firstKey = firstRun ? selKey(runSel(firstRun)) : null;
  if (grouping.listed === 0) {
    return (
      <Panel id="runs" title="Runs" count={0}>
        {grouping.pinned.length > 0 ? (
          <PanelEmpty message="No other runs in the last 24 hours." />
        ) : (
          <PanelEmpty
            message="No agent runs on this project in the last 24 hours."
            detail="Assign an issue to an agent to start a run."
            action={<ButtonLink href={`/issues?project=${encodeURIComponent(projectId)}`}>Open issues</ButtonLink>}
          />
        )}
      </Panel>
    );
  }
  return (
    <Panel id="runs" title="Runs" count={grouping.listed}>
      {grouping.groups.map((g) => (
        <div key={g.key}>
          <div className="flex h-8 items-baseline gap-2 px-3 pt-2">
            {g.planPath ? (
              <>
                <span className="shrink-0 text-body font-semibold text-ink">{g.planTitle}</span>
                <span className="min-w-0 truncate font-mono text-micro text-ink-subtle" title={g.planPath}>
                  {g.planPath}
                </span>
              </>
            ) : (
              <span className="text-body font-semibold text-ink">Runs outside a plan</span>
            )}
          </div>
          {g.units.map((u) => (
            <div key={u.unitId ?? "none"}>
              {g.planPath && u.unitId ? (
                <p className="px-3 pt-1 text-xs text-ink-subtle">
                  <span className="font-mono">{u.unitId}</span> {u.unitTitle}
                </p>
              ) : null}
              {u.runs.map((r) => (
                <RunRow key={r.id} run={r} nav={nav} firstKey={firstKey} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </Panel>
  );
}
