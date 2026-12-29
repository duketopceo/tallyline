import type { ReactNode } from "react";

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
    <svg aria-hidden viewBox="0 0 48 32" className="h-8 w-12 fill-none stroke-lining" strokeWidth={1.5} strokeLinecap="square" strokeLinejoin="miter">
      <path d="M5 4h38v24H5z" />
      <path d="M11 8v16M20 8v16M29 8v16M38 8v16" />
      <path d="M8 23L41 8" className="stroke-accent" />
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
      className="flex flex-col items-center px-6 py-12 text-center"
    >
      {mark ?? <TallyStrokes />}
      <h3 className="font-display mt-4 text-headline font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-body text-ink-subtle">{reason}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
