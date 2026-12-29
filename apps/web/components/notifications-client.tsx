"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Row } from "@tallyline/silver-lining/react";
import { RelativeTime } from "@/components/primitives";

import { isTypingTarget } from "@/lib/typing-target";
export interface InboxRow {
  id: number;
  kind: "assigned" | "mention" | "review_pending" | "dispatch_failed";
  issueId: string | null;
  issueKey: string | null;
  issueTitle: string | null;
  actorType: string;
  actorId: string | null;
  readAt: string | null;
  createdAt: string;
}

const KIND_TEXT: Record<InboxRow["kind"], string> = {
  assigned: "assigned you",
  mention: "mentioned you on",
  review_pending: "is waiting for review",
  dispatch_failed: "dispatch failed on",
};


export function NotificationsClient({ rows }: { rows: InboxRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  async function markAll() {
    if (busy) return;
    setBusy(true);
    await fetch("/api/notifications/read-all", { method: "POST" });
    setBusy(false);
    router.refresh();
  }

  const unread = rows.filter((r) => !r.readAt);

  const openRow = useCallback(
    (n: InboxRow) => {
      if (!n.readAt) {
        void fetch(`/api/notifications/${n.id}`, { method: "POST" }).then(() => router.refresh());
      }
      if (n.issueKey) router.push(`/issues/${n.issueKey}`);
    },
    [router],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const row = rows[cursor];
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(c + 1, rows.length - 1));
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(c - 1, 0));
      } else if (e.key === "Enter" && row && !(e.target instanceof HTMLElement && ["A", "BUTTON"].includes(e.target.tagName))) {
        e.preventDefault();
        openRow(row);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rows, cursor, openRow]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  return (
    <>
      {unread.length > 0 && (
        <div className="sl-glass-chrome sticky top-0 z-10 flex justify-end border-b border-[var(--sl-gold-hairline)] px-4 py-1.5">
          <Button size="sm" variant="ghost" onClick={() => void markAll()} loading={busy} loadingLabel="Marking…">
            mark all read
          </Button>
        </div>
      )}
      <ul ref={listRef} className="flex-1 overflow-y-auto">
        {rows.map((n, i) => (
          <Row
            as="li"
            key={n.id}
            data-index={i}
            data-cursor={i === cursor}
            onMouseMove={() => setCursor(i)}
            className={`${n.readAt ? "opacity-60" : ""} ${i === cursor ? "bg-surface-2" : ""}`}
          >
            <button
              type="button"
              data-sl-control="row-button"
              onClick={() => openRow(n)}
              className="flex h-full min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            >
              <span
                aria-hidden
                className={`size-1.5 shrink-0 rounded-full ${
                  n.readAt ? "bg-transparent" : "bg-accent"
                }`}
              />
              {n.issueKey && (
                <span className="font-mono text-micro text-ink-tertiary">
                  {n.issueKey}
                </span>
              )}
              <span
                title={`${n.issueTitle ?? ""} — ${KIND_TEXT[n.kind]}`}
                className="min-w-0 flex-1 truncate text-body text-ink-muted"
              >
                {n.issueTitle ?? ""}
                <span className="text-ink-subtle"> — {KIND_TEXT[n.kind]}</span>
              </span>
              <RelativeTime iso={n.createdAt} />
            </button>
          </Row>
        ))}
      </ul>
    </>
  );
}
