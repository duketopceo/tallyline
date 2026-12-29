import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fmtDays, InsightsClient, Panel, type Insights } from "./insights-charts";
import { UsageCharts, shortDay } from "./usage-charts";

const empty: Insights = { cycleTime: { avgDays: 0, p50Days: 0, p90Days: 0, completed: 0, weekly: [] }, burnup: [], velocity: [], throughput: [] };

describe("insights views", () => {
  it("shows the kit empty state when nothing happened", () => {
    const html = renderToStaticMarkup(<InsightsClient insights={empty} />);
    expect(html).toContain('data-sl-control="empty-state"');
    expect(html).toContain("No activity yet");
  });

  it("a panel with no data shows an empty line instead of a chart or toggle", () => {
    const html = renderToStaticMarkup(
      <Panel title="Burnup" summary="s" rows={[]} columns={[{ key: "week", label: "Week" }]} empty="Nothing created yet.">
        <span>chart</span>
      </Panel>,
    );
    expect(html).toContain("Nothing created yet.");
    expect(html).not.toContain("Show table");
    expect(html).not.toContain("Show chart");
    expect(html).not.toContain(">chart<");
  });

  it("a panel with data renders the chart inside a Deco frame with segmented view toggles", () => {
    const html = renderToStaticMarkup(
      <Panel title="Burnup" summary="s" rows={[{ week: "W1" }]} columns={[{ key: "week", label: "Week" }]}>
        <span>chart</span>
      </Panel>,
    );
    expect(html).toContain("<figure");
    expect(html).toContain("sl-bezel-deco");
    expect(html).toContain("font-display");
    expect(html).toContain('role="group"');
    expect(html).toContain("Show chart");
    expect(html).toContain("Show table");
    expect(html).toContain('aria-pressed="true"');
  });

  it("renders the usage charts without a chart library, one framed panel each", () => {
    const html = renderToStaticMarkup(<UsageCharts daily={[{ day: "2026-10-11", seats: 2, agents: 1, agentRuns: 3, apiCalls: 9, storageBytes: 2_000_000 }]} />);
    for (const t of ["Agent runs", "API calls", "Members and agents", "Storage"]) expect(html).toContain(t);
    expect(html.match(/sl-bezel-deco/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it("empty usage shows the empty line", () => {
    expect(renderToStaticMarkup(<UsageCharts daily={[]} />)).toContain("No usage recorded yet.");
  });

  it("formats durations and metered days", () => {
    expect(fmtDays(0)).toBe("0m");
    expect(fmtDays(0.5)).toBe("12.0h");
    expect(fmtDays(2)).toBe("2.0d");
    expect(shortDay("2026-10-11")).toBe("Oct 11");
  });
});
