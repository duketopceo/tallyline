import type { IssueState, Priority } from "@tallyline/types";
import type { ActorRef } from "@/lib/actors";
import { initials, PRIORITY_LABEL, STATE_LABEL } from "@/lib/format";
import { PRIORITY_ICONS, STATE_ICONS } from "./icons";

// Status is never colour-only: every state has its own shape (Silver Lining
// section 5). Glyphs are 14px strokes that stay readable at 16px.
const STATE_TONE: Record<IssueState, string> = {
  triage: "text-attention",
  backlog: "text-neutral",
  todo: "text-ink-muted",
  in_progress: "text-attention",
  in_review: "text-ink-muted",
  done: "text-healthy",
  canceled: "text-ink-tertiary",
  duplicate: "text-ink-tertiary",
};

export function StateGlyph({ state, size = 14, labelled = true }: { state: IssueState; size?: number; labelled?: boolean }) {
  const Glyph = STATE_ICONS[state];
  const a11y = labelled ? { role: "img", "aria-label": STATE_LABEL[state] } : { "aria-hidden": true };
  return <Glyph size={size} className={`shrink-0 ${STATE_TONE[state]}`} {...a11y} />;
}

const STATE_PILL: Record<IssueState, string> = {
  triage: "border-attention text-attention",
  backlog: "border-lining text-ink-subtle",
  todo: "border-lining text-ink-subtle",
  in_progress: "border-attention text-attention",
  in_review: "border-lining-bright text-ink-muted",
  done: "border-healthy text-healthy",
  canceled: "border-lining-faint text-ink-tertiary",
  duplicate: "border-lining-faint text-ink-tertiary",
};

export function StatePill({ state }: { state: IssueState }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-micro uppercase ${STATE_PILL[state]}`}>
      <StateGlyph state={state} size={12} labelled={false} />
      {state.replace("_", " ")}
    </span>
  );
}

export function StateDot({ state }: { state: IssueState }) {
  const label = STATE_LABEL[state];
  return (
    <span className="inline-flex size-3 shrink-0 items-center justify-center" role="img" aria-label={label} title={label}>
      <StateGlyph state={state} size={12} labelled={false} />
    </span>
  );
}

export function PriorityGlyph({ priority, size = 14, labelled = true }: { priority: Priority; size?: number; labelled?: boolean }) {
  const Icon = PRIORITY_ICONS[priority];
  const tone = priority === "urgent" ? "text-urgent" : priority === "high" ? "text-attention" : "text-ink-subtle";
  const a11y = labelled ? { role: "img", "aria-label": PRIORITY_LABEL[priority] } : { "aria-hidden": true };
  return <Icon size={size} className={`shrink-0 ${tone}`} {...a11y} />;
}

export function Glint({ size = 12, label = "agent" }: { size?: 12 | 16 | 20; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0 fill-accent" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <path d="M12 1l2.6 7.4L22 11l-7.4 2.6L12 21l-2.6-7.4L2 11l7.4-2.6Z" />
    </svg>
  );
}

// human = initials disc; agent = squared chip with the glint, so the two are
// distinguishable without colour
export function Assignee({ type, name, size = 20 }: { type: "human" | "agent" | null | undefined; name: string | null; size?: number }) {
  if (!type || !name) {
    return (
      <span aria-label="Unassigned" role="img" style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-lining-strong text-ink-subtle" />
    );
  }
  if (type === "agent") {
    return (
      <span title={`${name} (agent)`} role="img" aria-label={`${name}, agent`} style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-xs border border-lining-strong bg-surface-3">
        <Glint size={12} label="" />
      </span>
    );
  }
  return (
    <span title={name} role="img" aria-label={name} data-glyph={initials(name)} style={{ width: size, height: size }} className="glyph-text inline-flex shrink-0 items-center justify-center rounded-full bg-surface-4 text-micro font-medium text-ink-muted" />
  );
}

export function Avatar({ actor }: { actor?: ActorRef | undefined }) {
  return <Assignee type={actor?.kind} name={actor?.name ?? null} />;
}

export function Kbd({ children, glyph }: { children?: React.ReactNode; glyph?: string }) {
  const cls = "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-current/40 px-1 font-mono text-micro uppercase tracking-[0.08em] text-current";
  if (glyph !== undefined) return <kbd aria-hidden data-glyph={glyph} className={`glyph-text ${cls}`} />;
  return <kbd className={cls}>{children}</kbd>;
}

export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden style={style} className={`sl-sheen-gold rounded-xs bg-surface-2 motion-safe:animate-pulse ${className}`} />;
}

const STREAM_CORE = {
  live: "bg-healthy",
  connecting: "bg-neutral",
  reconnecting: "bg-attention",
} as const;

/** One SSE state indicator everywhere: a gold ring around the connection-state core. */
export function StreamIndicator({ state, label }: { state: keyof typeof STREAM_CORE; label?: string }) {
  return (
    <span
      data-sl-control="stream-indicator"
      data-stream-state={state}
      className="inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border border-[var(--sl-gold-hairline)] bg-surface-1 pl-1.5 pr-2 text-micro font-medium text-ink"
    >
      <span aria-hidden className="inline-flex size-2.5 shrink-0 items-center justify-center rounded-full border border-accent/40">
        <span className={`size-1.5 rounded-full ${STREAM_CORE[state]}`} />
      </span>
      {label ?? (state === "live" ? "Live" : state === "connecting" ? "Connecting" : "Reconnecting")}
    </span>
  );
}
