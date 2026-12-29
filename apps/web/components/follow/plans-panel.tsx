"use client";

import { useState } from "react";
import type { FollowCore, FollowPlan, FollowUnit } from "@tallyline/types";
import { Button } from "@tallyline/silver-lining/react";
import { absTime, relTime, selKey, unitStatus, type Sel } from "@/lib/follow";
import { Glint, StatusBadge } from "./atoms";
import type { PanelData } from "./use-panel";
import { FollowRow, Panel, PanelEmpty, PanelError, PanelSkeleton, type RowNav } from "./panel";

const IMPORT_COMMAND = "tallyline import-plan <path> --project <name> --scope <SCOPE>";

export function shortUnitId(id: string): string {
  const parts = id.split("/").filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1]! : id;
}

function CopyCommand() {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2">
      <code className="break-words font-mono text-micro text-ink-muted">{IMPORT_COMMAND}</code>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          void navigator.clipboard.writeText(IMPORT_COMMAND).then(
            () => setCopied("done"),
            () => setCopied("failed"),
          );
        }}
      >
        {copied === "done" ? "Copied" : copied === "failed" ? "Copy failed" : "Copy command"}
      </Button>
    </span>
  );
}

const unitSel = (plan: FollowPlan, unit: FollowUnit): Sel => ({ kind: "unit", planPath: plan.path, unitId: unit.id });

function UnitRow({ plan, unit, run, nav, firstKey }: { plan: FollowPlan; unit: FollowUnit; run: FollowCore["runs"][number] | undefined; nav: RowNav; firstKey: string | null }) {
  const [tone, label] = unitStatus(unit);
  const live = unit.liveRunId ? run : undefined;
  return (
    <FollowRow
      nav={nav}
      panel="plans"
      sel={unitSel(plan, unit)}
      firstKey={firstKey}
      trailing={
        live ? (
          <a
            href={nav.hrefFor({ kind: "run", id: live.id })}
            tabIndex={-1}
            aria-label={`Open the live run on ${unit.id}`}
            onClick={(e) => {
              e.preventDefault();
              nav.select({ kind: "run", id: live.id });
            }}
            className="ml-2 flex shrink-0 items-center gap-1 rounded-xs text-xs text-accent hover:text-accent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
          >
            <Glint size={12} />
            Live
          </a>
        ) : null
      }
    >
      <span className="w-16 shrink-0 truncate whitespace-nowrap font-mono text-xs tabular-nums text-ink-subtle" title={unit.id}>{shortUnitId(unit.id)}</span>
      <span className="min-w-0 flex-1 truncate text-ink" title={unit.title}>
        {unit.title}
      </span>
      <StatusBadge tone={tone} label={label} />
    </FollowRow>
  );
}

export function PlansPanel({ core, nav }: { core: PanelData<FollowCore>; nav: RowNav }) {
  if (core.status === "loading") {
    return (
      <Panel id="plans" title="Plans">
        <PanelSkeleton rows={6} label="Loading plans" />
      </Panel>
    );
  }
  if (core.status === "error" || !core.data) {
    return (
      <Panel id="plans" title="Plans">
        <PanelError title="Plans did not load" reason={core.error ?? "The server could not be reached."} onRetry={core.reload} retrying={core.busy} />
      </Panel>
    );
  }
  const { plans, runs } = core.data;
  if (plans.length === 0) {
    return (
      <Panel id="plans" title="Plans" count={0}>
        <PanelEmpty message="No plan imported for this project." detail={<>Import a ce-plan document with <CopyCommand /> or the <code className="font-mono">import_plan</code> MCP tool.</>} />
      </Panel>
    );
  }
  const firstPlan = plans.find((p) => p.units.length > 0);
  const firstKey = firstPlan ? selKey(unitSel(firstPlan, firstPlan.units[0]!)) : null;
  return (
    <Panel id="plans" title="Plans" count={plans.reduce((n, p) => n + p.units.length, 0)}>
      {plans.map((plan) => (
        <div key={plan.path}>
          <p className="flex min-w-0 items-baseline gap-2 px-3 pb-1 pt-2">
            <span className="shrink-0 font-display text-body font-semibold text-ink">{plan.title}</span>
            <span className="min-w-0 truncate font-mono text-micro text-ink-subtle" title={plan.path}>
              {plan.path}
              {plan.latestImport ? ` @ ${plan.latestImport.sha}` : ""}
            </span>
          </p>
          {plan.latestImport ? (
            <p className="px-3 pb-1 font-mono text-micro tabular-nums text-ink-subtle" title={absTime(plan.latestImport.importedAt)}>
              imported {relTime(plan.latestImport.importedAt, nav.now)}
            </p>
          ) : (
            <p className="px-3 pb-1 text-micro text-ink-subtle">Imported before import records were kept.</p>
          )}
          {plan.units.map((u) => (
            <UnitRow key={u.id} plan={plan} unit={u} run={runs.find((r) => r.id === u.liveRunId)} nav={nav} firstKey={firstKey} />
          ))}
        </div>
      ))}
    </Panel>
  );
}
