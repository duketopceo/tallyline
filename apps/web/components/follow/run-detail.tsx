"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import type { FollowRun } from "@tallyline/types";
import { Button, EmptyState, ErrorState, SkeletonRegion, Skeleton, Textarea } from "@tallyline/silver-lining/react";
import { absTime, durationText, REFETCH_DEBOUNCE_MS, relTime, runStatus } from "@/lib/follow";
import { Glint, IdChip, StatusBadge } from "./atoms";
import { useRunStream } from "./run-stream";
import { usePanelData } from "./use-panel";

interface Activity {
  id: number;
  type: string;
  content: { body?: string; action?: string; parameter?: string; result?: string };
  createdAt: string;
}
interface SessionBody {
  session?: { id: string; status: string };
  activities: Activity[];
}

const isSessionBody = (x: unknown): x is SessionBody => typeof x === "object" && x !== null && Array.isArray((x as SessionBody).activities);

const LABEL: Record<string, string> = { thought: "Thought", action: "Step", elicitation: "Asked", response: "Replied", error: "Error", prompt: "You" };

function activityText(a: Activity): string {
  if (a.type === "action") return [a.content.action, a.content.parameter, a.content.result].filter(Boolean).join(" · ");
  return a.content.body ?? "";
}

async function apiMessage(res: Response): Promise<string> {
  try {
    const b = (await res.json()) as { error?: { message?: unknown } };
    if (typeof b.error?.message === "string") return b.error.message;
  } catch {
    // not JSON
  }
  return `The server answered ${res.status}.`;
}

function AnswerForm({ run, focusToken, onSent }: { run: FollowRun; focusToken: number; onSent: () => void }) {
  const root = useRef<HTMLElement>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Answer" focuses the field without remounting the form, so a draft survives it
  useEffect(() => {
    if (focusToken > 0) root.current?.querySelector("textarea")?.focus();
  }, [focusToken]);

  const send = useCallback(async () => {
    const text = reply.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/agent-sessions/${encodeURIComponent(run.id)}/activities`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content: { type: "prompt", body: text } }),
      });
      if (!res.ok) {
        setError(`${await apiMessage(res)} Your text is still here.`);
        return;
      }
      setReply("");
      onSent();
    } catch {
      setError("The reply was not sent: the server could not be reached. Your text is still here.");
    } finally {
      setBusy(false);
    }
  }, [reply, busy, run.id, onSent]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void send();
    }
  };

  return (
    <section
      ref={root}
      aria-label="Answer the agent"
      className="mt-4 border border-lining-faint border-l-2 border-t-2 border-l-attention border-t-accent bg-surface-1 px-3 py-3"
    >
      <p className="text-body font-semibold text-ink">{run.question ?? "Waiting for input"}</p>
      <div className="mt-2">
        <Textarea
          label="Your answer"
          labelHidden
          value={reply}
          onChange={(e) => setReply(e.currentTarget.value)}
          onKeyDown={onKeyDown}
          readOnly={busy}
          maxLength={4000}
          placeholder="Reply to the agent"
          error={error}
        />
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Button variant="primary" disabled={!reply.trim()} loading={busy} loadingLabel="Sending…" onClick={() => void send()}>
          Send answer
        </Button>
        <span className="font-mono text-micro text-ink-subtle">Cmd+Enter</span>
      </div>
    </section>
  );
}

function TimelineSkeleton() {
  return (
    <SkeletonRegion label="Loading the run timeline">
      <div className="mt-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex gap-3 border-b border-lining-faint py-3">
            <Skeleton width="3.5rem" />
            <Skeleton className="flex-1" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** The run in the detail pane: its session timeline, and the answer flow while it waits for input. */
export function RunDetail({ run, now, answerToken, onAnswered }: { run: FollowRun; now: number; answerToken: number; onAnswered: () => void }) {
  const { subscribe } = useRunStream();
  const activities = usePanelData(`/api/agent-sessions/${encodeURIComponent(run.id)}`, isSessionBody);
  const reload = useRef(activities.reload);
  reload.current = activities.reload;
  const [tone, label] = runStatus(run);

  // the timeline refetches, debounced, on events of this session
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribe((e) => {
      if (e.sessionId !== run.id) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => reload.current(), REFETCH_DEBOUNCE_MS);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [subscribe, run.id]);

  const list = activities.data?.activities ?? [];
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4" data-follow-detail="run">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone} label={label} />
        <Glint size={16} />
        <span className="text-body text-ink-muted">{run.agentName}</span>
        <IdChip>{run.issueKey}</IdChip>
        <span className="ml-auto font-mono text-xs tabular-nums text-ink-subtle" title={absTime(run.startedAt)}>
          {durationText(run.startedAt, run.endedAt, now)}
        </span>
      </div>
      <h2 className="mt-3 font-display text-title font-medium text-ink">
        <Link href={`/issues/${encodeURIComponent(run.issueKey)}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
          {run.issueTitle}
        </Link>
      </h2>
      {run.planPath ? (
        <p className="mt-1 truncate font-mono text-xs text-ink-subtle" title={run.planPath}>
          {run.planPath} {run.unitId}
        </p>
      ) : null}
      {run.status === "awaitingInput" ? <AnswerForm key={run.id} run={run} focusToken={answerToken} onSent={() => { activities.reload(); onAnswered(); }} /> : null}
      {activities.status === "loading" ? (
        <TimelineSkeleton />
      ) : activities.status === "error" ? (
        <ErrorState className="mt-4" title="The run timeline did not load" reason={activities.error ?? "The server could not be reached."} onRetry={activities.reload} retrying={activities.busy} />
      ) : list.length === 0 ? (
        <div className="mt-4 border-t border-lining-faint">
          <EmptyState compact title="No activity yet" reason="The agent has not reported anything on this run yet." />
        </div>
      ) : (
        <ol className="mt-4 border-t border-lining-faint">
          {list.map((a) => (
            <li key={a.id} className="flex gap-3 border-b border-lining-faint py-2 text-body">
              <span className="w-16 shrink-0 font-mono text-xs tabular-nums text-ink-subtle" title={absTime(a.createdAt)}>
                {relTime(a.createdAt, now)}
              </span>
              <span className="w-14 shrink-0 text-xs text-ink-subtle">{LABEL[a.type] ?? a.type}</span>
              <span className="min-w-0 whitespace-pre-wrap break-words text-ink-muted">{activityText(a)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
