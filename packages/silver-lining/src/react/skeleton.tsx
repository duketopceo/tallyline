import type { CSSProperties } from "react";
import { ROW_HEIGHT, type RowDensity } from "./row.tsx";
import { cx } from "./shared.ts";

export type SkeletonShape = "line" | "block" | "circle";

const SHAPE: Record<SkeletonShape, string> = {
  line: "h-2 rounded-xs",
  block: "h-16 rounded-xs",
  circle: "size-5 rounded-full",
};

export interface SkeletonProps {
  /** Pick the shape the loaded content will have, so nothing shifts on swap. */
  shape?: SkeletonShape;
  /** CSS length or percentage. */
  width?: string;
  /** CSS length. Overrides the shape's height, for example a 4px meter. */
  height?: string;
  className?: string;
}

/** One placeholder block. surface-2 with a warm-gold sheen, opacity-only pulse, static under reduced motion. */
export function Skeleton({ shape = "line", width, height, className }: SkeletonProps) {
  const style: CSSProperties | undefined = width || height ? { ...(width ? { width } : {}), ...(height ? { height } : {}) } : undefined;
  return (
    <div
      aria-hidden
      data-sl-control="skeleton"
      data-shape={shape}
      style={style}
      className={cx("sl-sheen-gold bg-surface-2 motion-safe:animate-pulse", SHAPE[shape], className)}
    />
  );
}

export interface SkeletonRowsProps {
  rows: number;
  /** Column widths of the loaded layout (CSS lengths or percentages), or "fill" for the flexible column. One bar per column. */
  columns: string[];
  density?: RowDensity;
}

/** Rows at the real row height with one bar per column, matching a loaded Table or list. */
export function SkeletonRows({ rows, columns, density = "default" }: SkeletonRowsProps) {
  return (
    <div aria-hidden data-sl-control="skeleton-rows">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className={cx("flex items-center gap-3 border-b border-lining-faint px-3 max-[480px]:h-11 pointer-coarse:h-11", ROW_HEIGHT[density])}>
          {columns.map((w, c) => (
            <div key={c} {...(w === "fill" ? {} : { style: { width: w } })} className={w === "fill" ? "min-w-0 flex-1" : "shrink-0"}>
              <Skeleton width={c === columns.length - 1 ? "60%" : "80%"} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
