"use client";

import type { MouseEvent, ReactNode } from "react";
import { EmptyState, ErrorState, Row, Section, SkeletonRegion, SkeletonRows } from "@tallyline/silver-lining/react";
import { selKey, type Sel } from "@/lib/follow";
import { ROW_FOCUS } from "./atoms";

// Shared frame of every Follow panel (DESIGN.md, Panel states). `data-follow-panel` is the contract
// the design gate's state matrix reads, and each panel states its own loading, empty and error.

export type PanelId = "needs-input" | "runs" | "plans" | "prs" | "ci" | "roadmap" | "versions" | "bind-repo";

export function Panel({ id, title, count, action, nested = false, children }: { id: PanelId; title: string; count?: number; action?: ReactNode; nested?: boolean; children: ReactNode }) {
  return (
    <div data-follow-panel={id} className={nested ? "" : "mx-4 pb-2"}>
      <Section title={title} {...(count === undefined ? {} : { count })} {...(action ? { action } : {})} {...(nested ? { className: "mt-1" } : {})}>
        {children}
      </Section>
    </div>
  );
}

export function PanelError({ title, reason, onRetry, retrying }: { title: string; reason: string; onRetry: () => void; retrying: boolean }) {
  return <ErrorState title={title} reason={reason} onRetry={onRetry} retrying={retrying} className="mt-2" />;
}

export function PanelEmpty({ message, detail, action }: { message: string; detail?: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState
      compact
      title={message}
      reason={
        <>
          {message}
          {detail ? <span className="mt-1 block text-xs">{detail}</span> : null}
        </>
      }
      action={action}
    />
  );
}

/** Rows at the real row height, one per row the loaded panel will show. */
export function PanelSkeleton({ rows, label }: { rows: number; label: string }) {
  return (
    <SkeletonRegion label={label}>
      <SkeletonRows rows={rows} columns={["3.5rem", "3rem", "fill", "2.5rem"]} />
    </SkeletonRegion>
  );
}

export interface RowNav {
  now: number;
  /** key of the row the detail pane shows, if it is a row */
  selectedKey: string | null;
  /** the one tabbable row per panel (roving tabindex) */
  tabKey: (panel: PanelId, firstKey: string | null) => string | null;
  select: (sel: Sel, opts?: { answer?: boolean }) => void;
  hrefFor: (sel: Sel) => string;
}

/**
 * A 36 px row: the kit Row for layout and state, a native link inside for the interactive part.
 * The link keeps its href so it opens in a new tab; a plain click selects in place.
 */
export function FollowRow({
  nav,
  panel,
  sel,
  firstKey,
  trailing,
  children,
}: {
  nav: RowNav;
  panel: PanelId;
  sel: Sel;
  firstKey: string | null;
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const key = selKey(sel);
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    nav.select(sel);
  };
  return (
    <Row selected={nav.selectedKey === key} className="pl-0 pr-3">
      <a
        href={nav.hrefFor(sel)}
        data-follow-row={key}
        data-follow-row-panel={panel}
        tabIndex={nav.tabKey(panel, firstKey) === key ? 0 : -1}
        onClick={onClick}
        className={`flex h-full min-w-0 flex-1 items-center gap-3 pl-3 max-[480px]:min-h-11 ${ROW_FOCUS}`}
      >
        {children}
      </a>
      {trailing}
    </Row>
  );
}
