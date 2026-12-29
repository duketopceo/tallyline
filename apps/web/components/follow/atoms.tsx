import type { ReactNode } from "react";
import type { Tone } from "@/lib/follow";

// Small atoms with no kit equivalent. Tokens only: no raw colours, no off-scale sizes.
// Status is always a dot plus words, never colour alone (DESIGN.md, Status table).

// Badge text stays ink: status colour text on its own soft wash drops below AA
// in light mode. The dot carries the status colour and the label stays readable.
const TONE_BG: Record<Tone, string> = {
  urgent: "bg-urgent-soft",
  attention: "bg-attention-soft",
  healthy: "bg-healthy-soft",
  neutral: "bg-neutral-soft",
};

const TONE_DOT: Record<Tone, string> = {
  urgent: "bg-urgent",
  attention: "bg-attention",
  healthy: "bg-healthy",
  neutral: "bg-neutral",
};

export function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill px-2 text-micro font-medium text-ink ${TONE_BG[tone]}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${TONE_DOT[tone]}`} />
      {label}
    </span>
  );
}

/** Four-point concave star from DESIGN.md (Shapes, The Glint). Static, agent provenance only. */
export function Glint({ size = 12 }: { size?: 12 | 16 | 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-label="agent" role="img" className="shrink-0 fill-glint">
      <path d="M8 0 L9.8 6.2 L16 8 L9.8 9.8 L8 16 L6.2 9.8 L0 8 L6.2 6.2 Z" />
    </svg>
  );
}

export function IdChip({ children }: { children: ReactNode }) {
  return <span className="shrink-0 rounded-xs border border-lining-faint bg-surface-2 px-1.5 font-mono text-micro text-ink-subtle">{children}</span>;
}

/** A fixed measure, not a progress spinner: role meter, with the words in the label. */
export function Meter({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div role="meter" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} aria-label={`${done} of ${total} done`} className="h-1 w-full rounded-pill bg-surface-3">
      <div className="h-full rounded-pill bg-healthy" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Focus ring for a link that fills a row: inset, so the row's own edges never clip it. */
export const ROW_FOCUS = "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
