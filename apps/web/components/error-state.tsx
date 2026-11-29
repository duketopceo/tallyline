import { ErrorState as KitErrorState } from "@tallyline/silver-lining/react";

// Delegates to the Silver Lining kit, which owns the chrome. Kept in its own module
// (not beside EmptyState and LoadingState) so a route that renders only an error
// state does not bundle the other two: Next does not drop unused exports per route.

interface LegacyErrorBase {
  title: string;
  detail: string;
  actionLabel: string;
}

// A retry is always required: either an in-place callback or a link.
export type ErrorStateProps =
  | (LegacyErrorBase & { onAction: () => void; actionHref?: never })
  | (LegacyErrorBase & { actionHref: string; onAction?: never });

export function ErrorState(props: ErrorStateProps) {
  const shared = { title: props.title, reason: props.detail, retryLabel: props.actionLabel };
  return props.actionHref !== undefined ? (
    <KitErrorState {...shared} retryHref={props.actionHref} />
  ) : (
    <KitErrorState {...shared} onRetry={props.onAction} />
  );
}
