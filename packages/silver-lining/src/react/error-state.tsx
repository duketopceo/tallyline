import type { ReactNode } from "react";
import { Button, ButtonLink } from "./button.tsx";
import { cx } from "./shared.ts";

interface ErrorStateBase {
  /** What broke, in plain words. */
  title: string;
  /** Why it broke. Required: no bare codes. */
  reason: ReactNode;
  /** "Retry" by default. Use "Re-authenticate" and similar when that is the recovery. */
  retryLabel?: string;
  className?: string;
}

/** Retry in place: a callback, for client components. */
interface RetryCallback extends ErrorStateBase {
  onRetry: () => void;
  /** The retry is in flight. */
  retrying?: boolean;
  retryHref?: never;
}

/** Retry by navigation: a link, for server components that cannot pass a function. */
interface RetryLink extends ErrorStateBase {
  retryHref: string;
  onRetry?: never;
  retrying?: never;
}

/** An error always offers the way forward, so one of `onRetry` or `retryHref` is required. */
export type ErrorStateProps = RetryCallback | RetryLink;

/**
 * Error panel for a region: stepped lining-bright and urgent edge, urgent dot, role="alert", a
 * right-aligned secondary action. It persists until resolved and never auto-dismisses.
 */
export function ErrorState({ title, reason, onRetry, retryHref, retryLabel = "Retry", retrying = false, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      data-sl-control="error-state"
      className={cx("flex items-start gap-3 rounded-md border border-l-2 border-l-urgent border-lining-bright bg-surface-1 p-4", className)}
    >
      <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-urgent" />
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink">{title}</p>
        <p className="mt-1 text-body text-ink-muted">{reason}</p>
      </div>
      {retryHref !== undefined ? (
        <ButtonLink size="sm" href={retryHref}>
          {retryLabel}
        </ButtonLink>
      ) : (
        <Button size="sm" loading={retrying} loadingLabel="Retrying…" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
