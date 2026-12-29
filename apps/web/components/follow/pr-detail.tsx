"use client";

import type { FollowCi, FollowCore, FollowPullRequest } from "@tallyline/types";
import { Button } from "@tallyline/silver-lining/react";
import { absTime, ciFor, githubHref, ciStatus, relTime, runStatus, type Sel } from "@/lib/follow";
import { IdChip, StatusBadge } from "./atoms";
import type { RowNav } from "./panel";
import type { PanelData } from "./use-panel";

const LINK = "text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** A pull request: its checks, the unit it carries and the runs that opened it. */
export function PrDetail({ core, pr, ci, noRepo, nav }: { core: FollowCore; pr: FollowPullRequest; ci: PanelData<FollowCi>; noRepo: boolean; nav: RowNav }) {
  const item = ci.status === "ready" ? ciFor(ci.data, pr) : null;
  const unit = pr.unitId ? core.plans.flatMap((p) => p.units.map((u) => ({ plan: p, unit: u }))).find((x) => x.unit.id === pr.unitId) : undefined;
  const runs = core.runs.filter((r) => pr.runIds.includes(r.id));
  const [tone, label] = item ? ciStatus(item) : noRepo ? (["neutral", "No repo bound"] as const) : ci.status === "loading" ? (["neutral", "Checking"] as const) : (["attention", "CI error"] as const);
  const open = (sel: Sel) => ({
    href: nav.hrefFor(sel),
    onClick: (e: React.MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      nav.select(sel);
    },
  });
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4" data-follow-detail="pr">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone} label={label} />
        <IdChip>{`${pr.repo}#${pr.number}`}</IdChip>
        <span className="text-xs text-ink-subtle">{pr.state === "unknown" ? "State unknown" : pr.state === "merged" ? "Merged" : pr.state === "closed" ? "Closed" : "Open"}</span>
      </div>
      <h2 className="mt-3 font-display text-title font-medium text-ink">{pr.title}</h2>
      {githubHref(pr.url) ? (
        <p className="mt-2">
          <a href={githubHref(pr.url)!} target="_blank" rel="noopener noreferrer" className={`text-body ${LINK}`}>
            Open on GitHub
          </a>
        </p>
      ) : null}
      <h3 className="mt-5 text-body font-semibold text-ink">Checks</h3>
      <div className="border-t border-lining-faint py-2 text-body text-ink-muted">
        {noRepo ? (
          "No repo is bound to this project, so checks are not read."
        ) : item ? (
          <>
            {label}
            {item.state === "unavailable" ? " The GitHub App needs the checks: read permission." : ""}
            {item.asOf ? <span className="font-mono tabular-nums" title={absTime(item.asOf)}> (cached)</span> : null}
          </>
        ) : ci.status === "loading" ? (
          "Reading checks from GitHub."
        ) : (
          <span className="flex items-center gap-3">
            Checks could not be read. {ci.error ?? ""}
            <Button size="sm" onClick={ci.reload} loading={ci.busy} loadingLabel="Retrying…">
              Retry
            </Button>
          </span>
        )}
      </div>
      <h3 className="mt-5 text-body font-semibold text-ink">Unit</h3>
      <div className="border-t border-lining-faint py-2 text-body">
        {unit ? (
          <a {...open({ kind: "unit", planPath: unit.plan.path, unitId: unit.unit.id })} className={LINK}>
            <span className="font-mono">{unit.unit.id}</span> {unit.unit.title}
          </a>
        ) : (
          <span className="text-ink-subtle">Not linked to a plan unit.</span>
        )}
      </div>
      <h3 className="mt-5 text-body font-semibold text-ink">Runs</h3>
      {runs.length === 0 ? (
        <p className="border-t border-lining-faint py-2 text-body text-ink-subtle">No run on this project named this pull request.</p>
      ) : (
        <ul className="border-t border-lining-faint">
          {runs.map((r) => {
            const [rt, rl] = runStatus(r);
            return (
              <li key={r.id} className="flex min-h-9 items-center gap-2 border-b border-lining-faint text-body">
                <StatusBadge tone={rt} label={rl} />
                <a {...open({ kind: "run", id: r.id })} className={`min-w-0 flex-1 truncate ${LINK}`} title={r.issueTitle}>
                  {r.agentName} on {r.issueKey}
                </a>
                <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">{relTime(r.lastActivityAt, nav.now)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
