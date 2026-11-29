import type { ReactNode } from "react";
import { cx } from "./shared.ts";

export type EmptyFlavor = "first-run" | "filtered" | "permission";

export interface EmptyStateProps {
  /** Headline: what belongs here. */
  title: string;
  /** Why it is empty. */
  reason: ReactNode;
  /** One action: a Button, or a keycap hint. */
  action?: ReactNode;
  flavor?: EmptyFlavor;
  /** Replaces the default tally strokes, for example a brand mark. */
  mark?: ReactNode;
  /** Inside a list panel: one body line and the action, no headline or mark. */
  compact?: boolean;
}

function TallyStrokes() {
  return (
    <svg aria-hidden viewBox="0 0 48 32" className="h-8 w-12 fill-none stroke-lining" strokeWidth={2} strokeLinecap="round">
      <path d="M10 4v24M19 4v24M28 4v24M37 4v24" />
      <path d="M4 22L44 10" className="stroke-lining-bright" />
    </svg>
  );
}

/**
 * Empty, never an error: an error-empty view uses ErrorState instead. Centred, with
 * tally strokes, a headline, a reason and one action.
 */
export function EmptyState({ title, reason, action, flavor = "first-run", mark, compact = false }: EmptyStateProps) {
  if (compact) {
    return (
      <div data-sl-control="empty-state" data-flavor={flavor} className="flex flex-wrap items-center gap-3 px-3 py-3">
        <p className="text-body text-ink-subtle">{reason}</p>
        {action}
      </div>
    );
  }
  return (
    <div
      data-sl-control="empty-state"
      data-flavor={flavor}
      className={cx("flex flex-col items-center px-6 py-12 text-center")}
    >
      {mark ?? <TallyStrokes />}
      <h3 className="mt-4 text-headline font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-body text-ink-subtle">{reason}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
