import { useId, type ReactNode } from "react";
import { cx } from "./shared.ts";

export interface SectionProps {
  title: string;
  /** Optional count, rendered in mono beside the title. */
  count?: number;
  /** Optional trailing action, usually a ghost Button. */
  action?: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "danger";
  id?: string;
  className?: string;
  children?: ReactNode;
}

/**
 * Hairline section: a heading over a 1px rule, then content. It replaces cards for
 * grouping, so it has no background, no shadow and no radius. Do not nest more
 * than one level.
 */
export function Section({ title, count, action, hint, tone = "default", id, className, children }: SectionProps) {
  const fallbackId = useId();
  const headingId = id ?? fallbackId;
  return (
    <section
      aria-labelledby={headingId}
      data-sl-control="section"
      className={cx("border-t pt-3", tone === "danger" ? "border-lining-bright" : "border-lining-faint", className)}
    >
      <header className="flex min-h-7 items-center gap-2">
        <span aria-hidden className="inline-flex shrink-0 items-center gap-1">
          <span className={cx("block size-1.5 border", tone === "danger" ? "border-urgent" : "border-accent")} />
          <span className={cx("block h-px w-3", tone === "danger" ? "bg-urgent" : "bg-accent")} />
        </span>
        <h2 id={headingId} className={cx("min-w-0 truncate text-body font-semibold", tone === "danger" ? "text-urgent" : "text-ink")}>
          {title}
        </h2>
        {count === undefined ? null : <span className="font-mono text-xs tabular-nums text-ink-subtle">{count}</span>}
        {action ? <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div> : null}
      </header>
      {hint ? <div className="mt-1 text-xs text-ink-subtle">{hint}</div> : null}
      {children}
    </section>
  );
}
