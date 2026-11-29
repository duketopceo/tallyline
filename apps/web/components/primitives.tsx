import type { IssueState, Priority } from "@tallyline/types";
import type { ActorRef } from "@/lib/actors";
import { PRIORITY_ICONS } from "./app/icons";

// DESIGN.md signature primitives — the "silver lining" system.
// Sparkle = agent provenance ONLY. Render it where an agent acted, never as decoration.

export function Sparkle({
  size = 12,
  label = "agent involved",
}: {
  size?: 12 | 16 | 20;
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 fill-accent"
      aria-label={label}
      role="img"
    >
      <path d="M12 1l2.6 7.4L22 11l-7.4 2.6L12 21l-2.6-7.4L2 11l7.4-2.6Z" />
    </svg>
  );
}

const STATE_PILL: Record<IssueState, string> = {
  triage: "border-attention text-attention",
  backlog: "border-lining text-ink-subtle",
  todo: "border-lining text-ink-subtle",
  in_progress: "border-attention text-attention",
  in_review: "border-accent text-accent",
  done: "border-healthy text-healthy",
  canceled: "border-lining-faint text-ink-tertiary",
  duplicate: "border-lining-faint text-ink-tertiary",
};

export function StatePill({ state }: { state: IssueState }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 font-mono text-[11px] uppercase ${STATE_PILL[state]}`}
    >
      {state.replace("_", " ")}
    </span>
  );
}

const STATE_DOT: Record<IssueState, string> = {
  triage: "bg-attention",
  backlog: "bg-neutral",
  todo: "bg-neutral",
  in_progress: "bg-attention",
  in_review: "bg-accent",
  done: "bg-healthy",
  canceled: "bg-ink-tertiary",
  duplicate: "bg-ink-tertiary",
};

export function StateDot({ state }: { state: IssueState }) {
  return (
    <span
      className={`h-2 w-2 shrink-0 rounded-full ${STATE_DOT[state]}`}
      role="img"
      aria-label={state.replace("_", " ")}
      title={state.replace("_", " ")}
    />
  );
}

// Linear-style priority glyph — bars for low→high, urgent gets the status
// color; "none" renders a quiet placeholder so columns stay aligned.
export function PriorityIcon({
  priority,
  size = 12,
}: {
  priority: Priority;
  size?: number;
}) {
  const Icon = PRIORITY_ICONS[priority];
  const tone = priority === "urgent" ? "text-urgent" : "text-ink-subtle";
  return (
    <Icon
      size={size}
      className={`shrink-0 ${tone}`}
      role="img"
      aria-label={priority === "none" ? "no priority" : priority}
    />
  );
}

export function LabelChip({
  label,
}: {
  label: { id: string; name: string; color: string };
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-lining-faint bg-surface-2 px-1.5 py-px font-mono text-[11px] text-ink-subtle">
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: label.color }}
      />
      {label.name}
    </span>
  );
}

// 20px identity disc; agents carry the 12px glint badge bottom-right per
// the provenance rule — humans never do.
export function Avatar({ actor }: { actor?: ActorRef | undefined }) {
  if (!actor) {
    return (
      <span
        className="inline-block h-5 w-5 shrink-0 rounded-full border border-dashed border-lining"
        title="unassigned"
        role="img"
        aria-label="unassigned"
      />
    );
  }
  return (
    <span className="relative inline-flex shrink-0" title={actor.name}>
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-lining bg-surface-3 font-mono text-[11px] text-ink-muted">
        {actor.initials}
      </span>
      {actor.kind === "agent" && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-surface-2">
          <Sparkle size={12} label={`agent: ${actor.name}`} />
        </span>
      )}
    </span>
  );
}

// compact clock for row metadata — "now", "4m", "7h", "12d", then a date
export function relativeTime(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  if (s < 86_400 * 30) return `${Math.floor(s / 86_400)}d`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function RelativeTime({ iso }: { iso: string }) {
  return (
    <span
      className="shrink-0 font-mono text-[11px] text-ink-tertiary"
      title={new Date(iso).toLocaleString()}
    >
      {relativeTime(iso)}
    </span>
  );
}

