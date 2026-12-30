"use client";

import Link from "next/link";
import type { FollowCore, FollowPlan, FollowUnit } from "@tallyline/types";
import { absTime, githubUrlFor, pullRequestsForUnit, relTime, runStatus, unitStatus, selKey, type Sel } from "@/lib/follow";
import { IdChip, StatusBadge } from "./atoms";
import type { RowNav } from "./panel";

const LINK = "text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4 border-b border-lining-faint text-body">
      <dt className="shrink-0 text-ink-subtle">{k}</dt>
      <dd className="min-w-0 truncate text-right text-ink">{children}</dd>
    </div>
  );
}

/** A plan unit: its state, issue, the runs that worked on it and the PRs that carry it. */
export function UnitDetail({ core, plan, unit, nav }: { core: FollowCore; plan: FollowPlan; unit: FollowUnit; nav: RowNav }) {
  const [tone, label] = unitStatus(unit);
  const runs = core.runs.filter((r) => r.planPath === plan.path && r.unitId === unit.id);
  const prs = pullRequestsForUnit(core, plan.path, unit.id);
  const source = githubUrlFor(core, { kind: "unit", planPath: plan.path, unitId: unit.id });
  const open = (sel: Sel) => ({
    href: nav.hrefFor(sel),
    onClick: (e: React.MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      nav.select(sel);
    },
  });
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4" data-follow-detail="unit">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone} label={label} />
        <IdChip>{unit.id}</IdChip>
        {unit.phase ? <span className="text-xs text-ink-subtle">{unit.phase}</span> : null}
      </div>
      <h2 className="mt-3 font-display text-title font-medium text-ink">{unit.title}</h2>
      <p className="mt-1 truncate font-mono text-xs text-ink-subtle" title={plan.path}>
        {plan.path}
      </p>
      <dl className="mt-4 border-t border-lining-faint">
        <Fact k="Issue">
          {unit.issueKey ? (
            <Link href={`/issues/${encodeURIComponent(unit.issueKey)}`} className={`font-mono ${LINK}`}>
              {unit.issueKey}
            </Link>
          ) : (
            <span className="text-ink-subtle">No issue yet</span>
          )}
        </Fact>
        <Fact k="Plan import">
          {plan.latestImport ? (
            <span className="font-mono tabular-nums" title={absTime(plan.latestImport.importedAt)}>
              {plan.latestImport.sha} · {relTime(plan.latestImport.importedAt, nav.now)}
            </span>
          ) : (
            <span className="text-ink-subtle">Imported before import records were kept</span>
          )}
        </Fact>
        {source ? (
          <Fact k="Source">
            <a href={source} target="_blank" rel="noopener noreferrer" className={LINK}>
              Open on GitHub
            </a>
          </Fact>
        ) : null}
      </dl>
      <h3 className="mt-5 text-body font-semibold text-ink">Runs</h3>
      {runs.length === 0 ? (
        <p className="py-2 text-body text-ink-subtle">No run on this unit in the last 24 hours.</p>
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
      <h3 className="mt-5 text-body font-semibold text-ink">Pull requests</h3>
      {prs.length === 0 ? (
        <p className="py-2 text-body text-ink-subtle">No pull request linked to this unit.</p>
      ) : (
        <ul className="border-t border-lining-faint">
          {prs.map((p) => (
            <li key={selKey({ kind: "pr", repo: p.repo, number: p.number })} className="flex min-h-9 items-center gap-2 border-b border-lining-faint text-body">
              <span className="shrink-0 font-mono text-xs tabular-nums text-ink-subtle">#{p.number}</span>
              <a {...open({ kind: "pr", repo: p.repo, number: p.number })} className={`min-w-0 flex-1 truncate ${LINK}`} title={p.title}>
                {p.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
