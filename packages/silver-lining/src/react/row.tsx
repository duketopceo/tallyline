import type { HTMLAttributes } from "react";
import { cx, TRANSITION_COLORS } from "./shared.ts";

export type RowDensity = "compact" | "default" | "comfortable";

export const ROW_HEIGHT: Record<RowDensity, string> = {
  compact: "h-8",
  default: "h-9",
  comfortable: "h-10",
};

/** Class list of a row. Table rows reuse it so both follow one contract. */
export function rowClass({
  density = "default",
  selected = false,
  table = false,
}: { density?: RowDensity; selected?: boolean; table?: boolean } = {}): string {
  return cx(
    "border-b border-l-2 border-l-transparent border-lining-faint text-body scroll-mt-10 focus-visible:-outline-offset-2",
    // table rows keep display: table-row and take a fixed 44 pt height on touch layouts
    table ? "max-[480px]:h-11 pointer-coarse:h-11" : "flex min-w-0 items-center gap-3 px-3 max-[480px]:h-auto max-[480px]:min-h-11 pointer-coarse:h-auto pointer-coarse:min-h-11",
    ROW_HEIGHT[density],
    selected ? "border-l-accent bg-accent-soft font-semibold text-ink" : "text-ink-muted hover:bg-surface-1",
    TRANSITION_COLORS,
  );
}

export interface RowProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "li";
  density?: RowDensity;
  selected?: boolean;
}

/**
 * Flat list row: 36 px, hairline bottom rule, no gaps, no card. Put a native link or
 * button inside for the interactive part; the row is layout and state only.
 */
export function Row({ as = "div", density = "default", selected = false, className, ...rest }: RowProps) {
  const Tag = as;
  return (
    <Tag
      {...rest}
      data-sl-control="row"
      data-selected={selected || undefined}
      aria-current={selected ? "true" : undefined}
      className={cx(rowClass({ density, selected }), className)}
    />
  );
}
