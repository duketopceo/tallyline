"use client";

import { useState } from "react";
import { Button, EmptyState as KitEmptyState, Table } from "@tallyline/silver-lining/react";
import { Glint } from "@/components/app/ui";
import { EmptyState } from "@/components/empty-state";
import { ChartLabelProvider, SvgChart } from "@/components/svg-chart";

export interface Insights {
  cycleTime: {
    avgDays: number;
    p50Days: number;
    p90Days: number;
    completed: number;
    weekly: { week: string; avgDays: number; count: number }[];
  };
  burnup: { week: string; total: number; done: number }[];
  velocity: {
    team: string;
    cycle: string;
    done: number;
    issueCount: number;
    estimateDone: number;
    estimateTotal: number;
  }[];
  throughput: { week: string; human: number; agent: number; system: number }[];
}

// durations read as minutes, hours or days, never as raw floats
export function fmtDays(d: number): string {
  if (!Number.isFinite(d) || d <= 0) return "0m";
  if (d < 1 / 1440) return "<1m";
  if (d < 1 / 24) return `${Math.round(d * 1440)}m`;
  if (d < 1) return `${(d * 24).toFixed(1)}h`;
  return `${d.toFixed(1)}d`;
}

export function Panel({
  title,
  hint,
  rows,
  columns,
  empty,
  summary,
  children,
}: {
  title: string;
  hint?: string | undefined;
  rows: Record<string, string | number>[];
  columns: { key: string; label: string }[];
  empty?: string;
  summary: string;
  children: React.ReactNode;
}) {
  const [table, setTable] = useState(false);
  const widths = columns.map((_, i) => (i === 0 ? "34%" : `${Math.floor(66 / Math.max(1, columns.length - 1))}%`));
  const segment = (selected: boolean) =>
    `min-h-6 rounded-xs px-2 font-mono text-micro uppercase tracking-[0.06em] tabular-nums ${
      selected ? "sl-sheen-gold bg-surface-2 text-ink" : "text-ink-subtle"
    }`;
  return (
    <section aria-label={title} className="sl-bezel-deco flex min-h-0 min-w-0 flex-col rounded-sm bg-surface-1 p-4">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display text-body font-semibold text-ink">{title}</h2>
        {hint && <span className="font-mono text-micro tabular-nums text-ink-subtle">{hint}</span>}
        {!empty && (
          <div role="group" aria-label={`${title} view`} className="ml-auto inline-flex rounded-sm border border-control bg-surface-1 p-0.5">
            <Button variant="ghost" size="sm" aria-pressed={!table} onClick={() => setTable(false)} className={segment(!table)}>
              Show chart
            </Button>
            <Button variant="ghost" size="sm" aria-pressed={table} onClick={() => setTable(true)} className={segment(table)}>
              Show table
            </Button>
          </div>
        )}
      </div>
      {empty ? (
        <KitEmptyState compact title={title} reason={empty} />
      ) : table ? (
        <div className="scroll-quiet max-h-44 min-h-36 flex-1 overflow-y-auto">
          <Table
            label={`${title} data`}
            columns={columns.map((c, i) => ({ key: c.key, header: c.label, width: widths[i]!, numeric: i > 0, cell: (r: Record<string, string | number>) => r[c.key] ?? "" }))}
            rows={rows}
            rowKey={(r) => String(rows.indexOf(r))}
          />
        </div>
      ) : (
        <figure className="m-0 min-h-36 flex-1">
          <ChartLabelProvider value={summary}>{children}</ChartLabelProvider>
        </figure>
      )}
    </section>
  );
}

function Stat({ label, value, sub, glint }: { label: string; value: string; sub?: string | undefined; glint?: boolean }) {
  return (
    <div className="sl-bezel-deco min-w-0 rounded-sm bg-surface-1 px-4 py-3">
      <p className="flex items-center gap-1.5 text-micro uppercase tracking-[0.08em] text-ink-subtle">{glint && <Glint size={12} label="" />}{label}</p>
      <p className="mt-1.5 font-display text-2xl font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">{value}</p>
      {sub && <p className="mt-1.5 font-mono text-micro tabular-nums text-ink-subtle">{sub}</p>}
    </div>
  );
}

export function InsightsClient({ insights }: { insights: Insights }) {
  const { cycleTime, burnup, velocity, throughput } = insights;
  const empty = cycleTime.completed === 0 && burnup.length === 0 && velocity.length === 0;

  if (empty) {
    return (
      <div className="flex flex-1 flex-col justify-center">
        <EmptyState title="No activity yet" detail="Cycle time, burnup and throughput appear once issues move through the board. Move one issue to Done to see the first data point." />
      </div>
    );
  }
  const totals = throughput.reduce((a, w) => ({ h: a.h + w.human, g: a.g + w.agent, s: a.s + w.system }), { h: 0, g: 0, s: 0 });
  const all = totals.h + totals.g + totals.s;
  const agentShare = all ? Math.round((totals.g / all) * 100) : 0;
  const lastBurn = burnup.at(-1);

  return (
    <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
      <div className="grid grid-cols-2 gap-2 p-2 lg:grid-cols-4">
        <Stat label="Median cycle time" value={fmtDays(cycleTime.p50Days)} sub={`p90 ${fmtDays(cycleTime.p90Days)}`} />
        <Stat label="Issues done" value={String(lastBurn?.done ?? cycleTime.completed)} sub={lastBurn ? `of ${lastBurn.total} created` : undefined} />
        <Stat label="Finished by agents" value={`${agentShare}%`} sub={`${totals.g} of ${all} done events`} glint />
        <Stat label="Completed cycles" value={String(velocity.length)} />
      </div>
      <div className="grid grid-cols-1 gap-2 px-2 pb-2 lg:grid-cols-2">
        <Panel
          title="Cycle time"
          hint={`${cycleTime.completed} done · avg ${fmtDays(cycleTime.avgDays)} · p50 ${fmtDays(cycleTime.p50Days)} · p90 ${fmtDays(cycleTime.p90Days)}`}
          summary={`Average cycle time per week, ${cycleTime.weekly.length} weeks`}
          columns={[{ key: "week", label: "Week" }, { key: "avg", label: "Average" }, { key: "count", label: "Issues" }]}
          rows={cycleTime.weekly.map((w) => ({ week: w.week, avg: fmtDays(w.avgDays), count: w.count }))}
          {...(cycleTime.weekly.length === 0 ? { empty: "No finished issues yet. Cycle time runs from In progress to Done." } : {})}
        >
          <SvgChart
            kind="bar"
            categories={cycleTime.weekly.map((w) => w.week)}
            series={[{ id: "avg", label: "Average cycle time", tone: "ink-muted", values: cycleTime.weekly.map((w) => w.avgDays) }]}
            format={fmtDays}
          />
        </Panel>

        <Panel
          title="Burnup"
          hint="weekly cumulative, created vs done"
          summary={`Burnup over ${burnup.length} weeks`}
          columns={[{ key: "week", label: "Week" }, { key: "total", label: "Created" }, { key: "done", label: "Done" }]}
          rows={burnup.map((b) => ({ week: b.week, total: b.total, done: b.done }))}
          {...(burnup.length === 0 ? { empty: "Nothing created yet." } : {})}
        >
          <SvgChart
            kind="line"
            integer
            categories={burnup.map((b) => b.week)}
            series={[
              { id: "total", label: "Created", tone: "ink-subtle", values: burnup.map((b) => b.total) },
              { id: "done", label: "Done", tone: "accent", values: burnup.map((b) => b.done) },
            ]}
          />
        </Panel>

        <Panel
          title="Throughput"
          hint="issues done per week, humans and agents"
          summary={`Issues done per week by actor, ${throughput.length} weeks`}
          columns={[{ key: "week", label: "Week" }, { key: "human", label: "Humans" }, { key: "agent", label: "Agents" }, { key: "system", label: "System" }]}
          rows={throughput.map((t) => ({ week: t.week, human: t.human, agent: t.agent, system: t.system }))}
          {...(throughput.length === 0 ? { empty: "No issues done yet." } : {})}
        >
          <SvgChart
            kind="stacked"
            integer
            categories={throughput.map((t) => t.week)}
            series={[
              { id: "human", label: "Humans", tone: "ink-muted", values: throughput.map((t) => t.human) },
              { id: "agent", label: "Agents", tone: "accent", values: throughput.map((t) => t.agent) },
              { id: "system", label: "System", tone: "lining-strong", values: throughput.map((t) => t.system) },
            ]}
          />
        </Panel>

        <Panel
          title="Velocity"
          hint={velocity.length ? `${velocity.length} completed cycles` : undefined}
          summary={`Issues and estimate completed per cycle, ${velocity.length} cycles`}
          columns={[{ key: "cycle", label: "Cycle" }, { key: "done", label: "Issues done" }, { key: "estimateDone", label: "Estimate done" }]}
          rows={velocity.map((v) => ({ cycle: v.cycle, done: v.done, estimateDone: v.estimateDone }))}
          {...(velocity.length === 0 ? { empty: "No completed cycles yet. Complete a cycle to see velocity." } : {})}
        >
          <SvgChart
            kind="grouped"
            integer
            categories={velocity.map((v) => v.cycle)}
            series={[
              { id: "done", label: "Issues done", tone: "accent", values: velocity.map((v) => v.done) },
              { id: "est", label: "Estimate done", tone: "ink-subtle", values: velocity.map((v) => v.estimateDone) },
            ]}
          />
        </Panel>
      </div>
    </div>
  );
}
