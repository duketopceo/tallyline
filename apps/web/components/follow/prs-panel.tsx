"use client";

import type { FollowCi, FollowCore } from "@tallyline/types";
import { selKey, type Sel } from "@/lib/follow";
import type { PanelData } from "./use-panel";
import { CiBlock, CiCell, CiRetry } from "./ci-cell";
import { FollowRow, Panel, PanelEmpty, PanelError, PanelSkeleton, type RowNav } from "./panel";

type Pr = FollowCore["pullRequests"][number];
const prSel = (pr: Pr): Sel => ({ kind: "pr", repo: pr.repo, number: pr.number });

export function PrsPanel({ core, ci, nav, noRepo }: { core: PanelData<FollowCore>; ci: PanelData<FollowCi>; nav: RowNav; noRepo: boolean }) {
  if (core.status === "loading") {
    return (
      <Panel id="prs" title="Pull requests">
        <PanelSkeleton rows={3} label="Loading pull requests" />
        <CiBlock ci={ci} hasPrs={false} />
      </Panel>
    );
  }
  if (core.status === "error" || !core.data) {
    return (
      <Panel id="prs" title="Pull requests">
        <PanelError title="Pull requests did not load" reason={core.error ?? "The server could not be reached."} onRetry={core.reload} retrying={core.busy} />
        {noRepo ? null : <CiBlock ci={ci} hasPrs={false} />}
      </Panel>
    );
  }
  const prs = core.data.pullRequests;
  const firstKey = prs[0] ? selKey(prSel(prs[0])) : null;
  return (
    <Panel id="prs" title="Pull requests" count={prs.length}>
      {prs.length === 0 ? (
        <PanelEmpty message="No pull requests linked to this project's runs." detail="A PR appears when a run opens one or a PR link is added to an issue." />
      ) : (
        prs.map((pr) => (
          <FollowRow key={`${pr.repo}#${pr.number}`} nav={nav} panel="prs" sel={prSel(pr)} firstKey={firstKey} trailing={noRepo ? null : <CiRetry pr={pr} ci={ci} />}>
            <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">#{pr.number}</span>
            <span className="min-w-0 flex-1 truncate text-ink" title={pr.title}>
              {pr.title}
            </span>
            {pr.state === "merged" ? <span className="shrink-0 text-xs text-ink-subtle">Merged</span> : null}
            <CiCell pr={pr} ci={ci} noRepo={noRepo} />
          </FollowRow>
        ))
      )}
      {noRepo ? null : <CiBlock ci={ci} hasPrs={prs.length > 0} />}
    </Panel>
  );
}
