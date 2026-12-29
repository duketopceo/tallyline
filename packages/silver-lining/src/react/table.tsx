import type { ReactNode } from "react";
import { rowClass, type RowDensity } from "./row.tsx";
import { cx, FOCUS_RING, TRANSITION_COLORS } from "./shared.ts";

export interface Column<T> {
  key: string;
  header: string;
  /** Fixed width as a CSS length or percentage. Columns never auto-size. */
  width: string;
  /** Right-aligned, mono, tabular-nums. Use for numbers, times and durations. */
  numeric?: boolean;
  /** Mono without alignment, for IDs and hashes. */
  mono?: boolean;
  sortable?: boolean;
  cell: (row: T) => ReactNode;
  /** Plain-text value for the truncation tooltip. Defaults to the cell when it is a string or number. */
  title?: (row: T) => string;
}

export interface SortState {
  key: string;
  direction: "ascending" | "descending";
}

export interface TableProps<T> {
  /** Accessible name. It also labels the horizontal-scroll region on narrow screens. */
  label: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  density?: RowDensity;
  selectedKey?: string | null;
  sort?: SortState | null;
  onSortChange?: (key: string) => void;
}

function plain(v: ReactNode): string | undefined {
  return typeof v === "string" || typeof v === "number" ? String(v) : undefined;
}

/**
 * Structured table: sticky 32 px header, fixed column widths, numeric columns in
 * right-aligned mono tabular-nums, truncating cells with a title, hairline rows.
 * It scrolls sideways only inside its own labelled region at 480 px and narrower.
 */
export function Table<T>({ label, columns, rows, rowKey, density = "default", selectedKey, sort, onSortChange }: TableProps<T>) {
  return (
    <div
      role="region"
      aria-label={label}
      // keyboard users can scroll the region; it never scrolls at desktop widths
      tabIndex={0}
      data-sl-control="table"
      // the one permitted horizontal scroller on narrow screens; the rendered gate skips its subtree
      data-scroll-x=""
      // relative: absolutely positioned descendants (sr-only labels) stay inside the scroller
      className={cx("relative min-w-0 overflow-x-clip max-[480px]:overflow-x-auto", FOCUS_RING)}
    >
      <table className="w-full table-fixed border-separate border-spacing-0 text-body tabular-nums max-[480px]:min-w-160">
        <caption className="sr-only">{label}</caption>
        <colgroup>
          {columns.map((c) => (
            <col key={c.key} style={{ width: c.width }} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-10">
          <tr className="h-8">
            {columns.map((c) => {
              const sorted = sort?.key === c.key ? sort.direction : undefined;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={c.sortable ? (sorted ?? "none") : undefined}
                  className={cx(
                    "sl-glass-chrome truncate border-b border-lining-faint px-3 text-micro font-medium uppercase text-ink-subtle",
                    c.numeric ? "text-right" : "text-left",
                  )}
                >
                  {c.sortable && onSortChange ? (
                    <button
                      type="button"
                      data-sl-control="table-sort"
                      onClick={() => onSortChange(c.key)}
                      className={cx("max-w-full truncate uppercase hover:text-ink max-[480px]:min-h-11 pointer-coarse:min-h-11", TRANSITION_COLORS, FOCUS_RING)}
                    >
                      {c.header}
                      {sorted ? <span aria-hidden> {sorted === "ascending" ? "↑" : "↓"}</span> : null}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = selectedKey === key;
            return (
              <tr
                key={key}
                data-sl-control="row"
                data-selected={selected || undefined}
                aria-current={selected ? "true" : undefined}
                className={rowClass({ density, selected, table: true })}
              >
                {columns.map((c) => {
                  const content = c.cell(row);
                  const title = c.title ? c.title(row) : plain(content);
                  return (
                    <td
                      key={c.key}
                      {...(title ? { title } : {})}
                      className={cx(
                        "truncate border-b border-lining-faint px-3",
                        c.numeric && "text-right font-mono tabular-nums",
                        c.mono && "font-mono",
                      )}
                    >
                      {content}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
