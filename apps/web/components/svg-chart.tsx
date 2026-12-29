"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  bandLayout,
  gridTicks,
  linePath,
  linearScale,
  nearestIndex,
  niceTicks,
  pickTickIndices,
  pointPositions,
  positive,
  spreadLabels,
  stackSegments,
  stepIndex,
} from "@/lib/chart-geometry";

// Hand-built SVG charts, token colours only (DESIGN.md "Data visualisation"): gold-first
// series, neutral comparison bands, status overlays, hairline gridlines, direct value
// labels, frosted keyboard tooltips and no entrance animation.

export type Tone =
  | "accent"
  | "ink-muted"
  | "ink-subtle"
  | "lining-strong"
  | "attention"
  | "healthy"
  | "urgent";

// whole class strings, so Tailwind can see them
const FILL: Record<Tone, string> = {
  accent: "fill-accent",
  "ink-muted": "fill-ink-muted",
  "ink-subtle": "fill-ink-subtle",
  "lining-strong": "fill-lining-strong",
  attention: "fill-attention",
  healthy: "fill-healthy",
  urgent: "fill-urgent",
};
const STROKE: Record<Tone, string> = {
  accent: "stroke-accent",
  "ink-muted": "stroke-ink-muted",
  "ink-subtle": "stroke-ink-subtle",
  "lining-strong": "stroke-lining-strong",
  attention: "stroke-attention",
  healthy: "stroke-healthy",
  urgent: "stroke-urgent",
};
const BG: Record<Tone, string> = {
  accent: "bg-accent",
  "ink-muted": "bg-ink-muted",
  "ink-subtle": "bg-ink-subtle",
  "lining-strong": "bg-lining-strong",
  attention: "bg-attention",
  healthy: "bg-healthy",
  urgent: "bg-urgent",
};

export interface ChartSeries {
  id: string;
  label: string;
  tone: Tone;
  /** One value per category. */
  values: number[];
}

export type ChartKind = "bar" | "grouped" | "stacked" | "line" | "step";

export interface SvgChartProps {
  kind: ChartKind;
  categories: string[];
  series: ChartSeries[];
  /** Formats values for labels and the tooltip. */
  format?: (n: number) => string;
  /** Formats y-axis ticks. Defaults to `format`. */
  axisFormat?: (n: number) => string;
  /** Data are whole numbers: no fractional ticks. */
  integer?: boolean;
  height?: number;
}

const CHAR_PX = 7.2;
const MAX_BAR_PX = 48;
const LABEL_GAP = 12;
const BOTTOM = 22;
const MAX_LABEL_CHARS = 14;

/** Axis labels longer than the cap are cut with an ellipsis; the tooltip and table keep the full text. */
function shortLabel(c: string): string {
  return c.length > MAX_LABEL_CHARS ? `${c.slice(0, MAX_LABEL_CHARS - 1)}…` : c;
}

const ChartLabelContext = createContext("Chart");
export const ChartLabelProvider = ChartLabelContext.Provider;

export const formatInt = (n: number) => n.toLocaleString("en-US");

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w !== undefined) setWidth(Math.floor(w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

export function SvgChart({ kind, categories, series, format = formatInt, axisFormat, integer = false, height = 176 }: SvgChartProps) {
  const label = useContext(ChartLabelContext);
  const [frameRef, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState(-1);
  const n = categories.length;
  const cursor = active < n ? active : -1;
  const isBar = kind === "bar" || kind === "grouped" || kind === "stacked";
  const multi = series.length > 1;
  const fmtAxis = axisFormat ?? format;

  const stacks = categories.map((_, i) => stackSegments(series.map((s) => s.values[i] ?? 0)));
  const dataMax = kind === "stacked" ? Math.max(0, ...stacks.map((st) => st.at(-1)?.y1 ?? 0)) : Math.max(0, ...series.flatMap((s) => s.values.map(positive)));
  const { max, ticks } = niceTicks(dataMax, 3, integer);
  const horizontalTicks = gridTicks(ticks);

  const endLabelPx = multi ? Math.max(...series.map((s) => (s.label.length + format(s.values.at(-1) ?? 0).length + 1) * CHAR_PX)) + LABEL_GAP + 12 : 24;
  const left = Math.max(...ticks.map((t) => fmtAxis(t).length)) * CHAR_PX + 12;
  const top = multi ? 8 : 18;
  const plotW = Math.max(0, width - left - endLabelPx);
  const plotH = Math.max(0, height - top - BOTTOM);
  const y = linearScale([0, max], [top + plotH, top]);

  const bands = bandLayout(n, plotW, left, 0.3, MAX_BAR_PX);
  const axisLabels = categories.map(shortLabel);
  const labelPx = Math.max(0, ...axisLabels.map((c) => c.length)) * CHAR_PX + 12;
  const edge = Math.min(labelPx / 2, plotW / 4);
  const lineX = pointPositions(n, Math.max(0, plotW - 2 * edge), left + edge);
  const centers = isBar ? categories.map((_, i) => bands.center(i)) : lineX;
  const tickIdx = pickTickIndices(n, isBar ? plotW : plotW - 2 * edge + labelPx, labelPx);

  const groupW = kind === "grouped" ? Math.max(1, (bands.bandwidth - 2 * (series.length - 1)) / series.length) : bands.bandwidth;
  const barX = (si: number, i: number) => (kind === "grouped" ? bands.left(i) + si * (groupW + 2) : bands.left(i));

  const valueLabelPx = Math.max(0, ...series.flatMap((s) => s.values.map((v) => format(v).length))) * CHAR_PX + 4;
  const showAllValues = !multi && isBar && bands.step >= valueLabelPx;
  const peak = series[0] ? series[0].values.indexOf(Math.max(...series[0].values)) : -1;

  // end-of-series labels: the legend, drawn where the series ends
  const last = n - 1;
  const anchors = series.map((s, si) => {
    const seg = stacks[last]?.[si];
    return kind === "stacked" && seg ? y((seg.y0 + seg.y1) / 2) : y(s.values[last] ?? 0);
  });
  const labelYs = multi ? spreadLabels(anchors, 14, top + 4, top + plotH) : [];

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") {
      setActive(-1);
      return;
    }
    const next = stepIndex(e.key, cursor, n);
    if (next === null) return;
    e.preventDefault();
    setActive(next);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (n === 0 || width === 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    setActive(nearestIndex(e.clientX - box.left, centers));
  };

  const activeText =
    cursor >= 0 && categories[cursor] !== undefined
      ? `${categories[cursor]}: ${series.map((s) => `${s.label} ${format(s.values[cursor] ?? 0)}`).join(", ")}`
      : "";
  const tipX = cursor >= 0 ? Math.min(Math.max(centers[cursor] ?? 0, 72), Math.max(72, width - 72)) : 0;

  return (
    <div
      ref={frameRef}
      role="group"
      aria-label={`${label}. Arrow keys step through values.`}
      tabIndex={0}
      onKeyDown={onKey}
      onFocus={() => setActive((a) => (a < 0 ? n - 1 : a))}
      onBlur={() => setActive(-1)}
      onPointerMove={onMove}
      onPointerLeave={(e) => {
        if (document.activeElement !== e.currentTarget) setActive(-1);
      }}
      className="relative w-full min-w-0"
      style={{ height }}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden focusable="false" className="absolute left-0 top-0 font-mono text-micro tabular-nums">
          {cursor >= 0 && isBar && <rect x={bands.center(cursor) - bands.step / 2} y={top} width={bands.step} height={plotH} className="fill-surface-2" />}
          {cursor >= 0 && !isBar && <line x1={centers[cursor]} x2={centers[cursor]} y1={top} y2={top + plotH} className="stroke-lining-strong" strokeWidth={1} />}

          {horizontalTicks.map((t) => (
            <line
              key={`grid-${t}`}
              x1={left}
              x2={left + plotW}
              y1={y(t)}
              y2={y(t)}
              className="stroke-lining-faint"
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          ))}
          {ticks.map((t) => (
            <text key={t} x={left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-subtle font-mono tabular-nums">
              {fmtAxis(t)}
            </text>
          ))}
          <line x1={left} x2={left + plotW} y1={y(0)} y2={y(0)} className="stroke-lining" strokeWidth={1} />

          {tickIdx.map((i) => (
            <text key={i} x={centers[i]} y={height - 6} textAnchor="middle" className="fill-ink-subtle font-mono tabular-nums">
              {axisLabels[i]}
            </text>
          ))}

          {kind === "stacked" &&
            categories.map((c, i) =>
              (stacks[i] ?? []).map((seg, si) =>
                seg.y1 > seg.y0 ? (
                  <rect key={`${c}-${i}-${si}`} x={bands.left(i)} y={y(seg.y1)} width={bands.bandwidth} height={Math.max(1, y(seg.y0) - y(seg.y1))} className={`${FILL[series[si]!.tone]} stroke-canvas`} strokeWidth={1} />
                ) : null,
              ),
            )}
          {(kind === "bar" || kind === "grouped") &&
            series.map((s, si) =>
              categories.map((c, i) => {
                const v = s.values[i] ?? 0;
                return v > 0 ? <rect key={`${s.id}-${c}-${i}`} x={barX(si, i)} y={y(v)} width={groupW} height={Math.max(1, y(0) - y(v))} className={FILL[s.tone]} /> : null;
              }),
            )}
          {(kind === "line" || kind === "step") &&
            series.map((s) => {
              const pts = s.values.map((v, i) => ({ x: lineX[i] ?? 0, y: y(v) }));
              return (
                <g key={s.id}>
                  <path d={linePath(pts, kind === "step")} fill="none" className={STROKE[s.tone]} strokeWidth={1.5} strokeLinejoin="round" />
                  {n <= 30 && pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={2} className={FILL[s.tone]} />)}
                  {cursor >= 0 && pts[cursor] && <circle cx={pts[cursor].x} cy={pts[cursor].y} r={4} fill="none" className={STROKE[s.tone]} strokeWidth={1.5} />}
                </g>
              );
            })}

          {!multi &&
            series[0] &&
            isBar &&
            series[0].values.map((v, i) =>
              v > 0 && (showAllValues || i === peak || (i === last && Math.abs(last - peak) * bands.step >= valueLabelPx)) ? (
                <text key={i} x={bands.center(i)} y={y(v) - 5} textAnchor="middle" className="fill-ink-muted">
                  {format(v)}
                </text>
              ) : null,
            )}
          {!multi && series[0] && !isBar && n > 0 && (
            <text x={lineX[last]} y={y(series[0].values[last] ?? 0) - 8} textAnchor="end" className="fill-ink-muted">
              {format(series[0].values[last] ?? 0)}
            </text>
          )}

          {multi &&
            series.map((s, si) => (
              <g key={s.id}>
                <rect x={left + plotW + 8} y={(labelYs[si] ?? 0) - 4} width={8} height={8} className={FILL[s.tone]} />
                <text x={left + plotW + LABEL_GAP + 8} y={labelYs[si]} dy="0.32em" className="fill-ink-muted">
                  {s.label} {format(s.values[last] ?? 0)}
                </text>
              </g>
            ))}
        </svg>
      )}

      {cursor >= 0 && categories[cursor] !== undefined && (
        <div
          aria-hidden
          style={{ left: tipX, top: 0 }}
          className="sl-glass-popover pointer-events-none absolute z-10 -translate-x-1/2 rounded-sm px-2 py-1 text-xs tabular-nums text-ink"
        >
          <p className="whitespace-nowrap text-ink-subtle">{categories[cursor]}</p>
          {series.map((s) => (
            <p key={s.id} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className={`size-2 shrink-0 rounded-xs ${BG[s.tone]}`} />
              <span className="text-ink-muted">{s.label}</span>
              <span className="ml-auto pl-3 font-mono tabular-nums">{format(s.values[cursor] ?? 0)}</span>
            </p>
          ))}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {activeText}
      </span>
    </div>
  );
}
