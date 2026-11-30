"use client";

import { formatInt as int, SvgChart } from "@/components/svg-chart";
import { Panel } from "./insights-charts";

export interface UsageDay {
  day: string;
  seats: number;
  agents: number;
  agentRuns: number;
  apiCalls: number;
  storageBytes: number;
}

const mb = (n: number) => `${n.toFixed(n >= 10 ? 0 : 2)} MB`;

/** "2026-10-11" -> "Oct 11" (UTC, so the label is the metered day) */
export function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function UsageCharts({ daily }: { daily: UsageDay[] }) {
  const data = daily.map((d) => ({ ...d, label: shortDay(d.day), storageMb: d.storageBytes / 1_000_000 }));
  const labels = data.map((d) => d.label);
  const runs = daily.reduce((s, d) => s + d.agentRuns, 0);
  const noData = daily.length === 0 ? { empty: "No usage recorded yet." } : {};
  const calls = daily.reduce((s, d) => s + d.apiCalls, 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2">
      <Panel
        title="Agent runs"
        hint={`${int(runs)} in ${daily.length} days`}
        summary={`Agent runs per day, ${daily.length} days`}
        columns={[{ key: "day", label: "Day" }, { key: "runs", label: "Agent runs" }]}
        rows={data.map((d) => ({ day: d.label, runs: d.agentRuns }))}
        {...noData}
      >
        <SvgChart kind="bar" integer categories={labels} series={[{ id: "runs", label: "agent runs", tone: "accent", values: data.map((d) => d.agentRuns) }]} />
      </Panel>

      <Panel
        title="API calls"
        hint={`${int(calls)} in ${daily.length} days`}
        summary={`API calls per day, ${daily.length} days`}
        columns={[{ key: "day", label: "Day" }, { key: "calls", label: "API calls" }]}
        rows={data.map((d) => ({ day: d.label, calls: d.apiCalls }))}
        {...noData}
      >
        <SvgChart kind="bar" integer categories={labels} series={[{ id: "calls", label: "API calls", tone: "ink-muted", values: data.map((d) => d.apiCalls) }]} />
      </Panel>

      <Panel
        title="Members and agents"
        hint="end-of-day count"
        summary={`Members and agents per day, ${daily.length} days`}
        columns={[{ key: "day", label: "Day" }, { key: "members", label: "Members" }, { key: "agents", label: "Agents" }]}
        rows={data.map((d) => ({ day: d.label, members: d.seats, agents: d.agents }))}
        {...noData}
      >
        <SvgChart
          kind="step"
          integer
         
          categories={labels}
          series={[
            { id: "seats", label: "members", tone: "ink-muted", values: data.map((d) => d.seats) },
            { id: "agents", label: "agents", tone: "accent", values: data.map((d) => d.agents) },
          ]}
        />
      </Panel>

      <Panel
        title="Storage"
        hint="issues, comments, activity and run logs"
        summary={`Storage used per day in MB, ${daily.length} days`}
        columns={[{ key: "day", label: "Day" }, { key: "storage", label: "Storage (MB)" }]}
        rows={data.map((d) => ({ day: d.label, storage: d.storageMb.toFixed(2) }))}
        {...noData}
      >
        <SvgChart kind="line" format={mb} categories={labels} series={[{ id: "storage", label: "storage", tone: "ink-muted", values: data.map((d) => d.storageMb) }]} />
      </Panel>
    </div>
  );
}
