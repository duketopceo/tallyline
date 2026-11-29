import type { ReactNode } from "react";
import { MOCK_NOW } from "@/lib/design-fixtures";

// Mock-only markup shaped like the planned control kit (Design v1, U5 replaces it
// with real kit components). Tokens only: no raw colours, no off-scale sizes.

export type Tone = "urgent" | "attention" | "healthy" | "neutral";

const TONE_CLASS: Record<Tone, string> = {
  urgent: "bg-urgent-soft text-urgent",
  attention: "bg-attention-soft text-attention",
  healthy: "bg-healthy-soft text-healthy",
  neutral: "bg-neutral-soft text-neutral",
};

/** Status is always dot plus label, never colour alone. */
export function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill px-2 text-micro font-medium ${TONE_CLASS[tone]}`}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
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

export function minutesAgo(iso: string): number {
  return Math.max(0, Math.round((Date.parse(MOCK_NOW) - Date.parse(iso)) / 60_000));
}

export function relative(minutes: number): string {
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / (60 * 24))}d ago`;
}

export function duration(startIso: string, endIso: string | null): string {
  const end = endIso ? Date.parse(endIso) : Date.parse(MOCK_NOW);
  const m = Math.max(0, Math.round((end - Date.parse(startIso)) / 60_000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function PrimaryButton({ children, href }: { children: ReactNode; href?: string }) {
  const cls =
    "inline-flex h-8 shrink-0 items-center max-[480px]:h-11 rounded-sm bg-accent px-3 text-body font-medium text-on-accent transition-colors hover:bg-accent-hover active:bg-accent-pressed";
  return href ? (
    <a href={href} className={cls}>
      {children}
    </a>
  ) : (
    <button type="button" className={cls}>
      {children}
    </button>
  );
}

export function SecondaryButton({ children, href }: { children: ReactNode; href?: string }) {
  const cls =
    "inline-flex h-8 shrink-0 items-center max-[480px]:h-11 rounded-sm border border-lining px-3 text-body font-medium text-ink transition-colors hover:border-lining-strong";
  return href ? (
    <a href={href} className={cls}>
      {children}
    </a>
  ) : (
    <button type="button" className={cls}>
      {children}
    </button>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`h-2 rounded-xs bg-surface-2 ${className}`} />;
}

export function IdChip({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-xs border border-lining-faint bg-surface-2 px-1.5 font-mono text-micro text-ink-subtle">
      {children}
    </span>
  );
}

export function Meter({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div
      role="progressbar"
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-label={`${done} of ${total} done`}
      className="h-1 w-full rounded-pill bg-surface-3"
    >
      <div className="h-full rounded-pill bg-healthy" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex h-10 min-w-0 items-center gap-3 border-b border-lining-faint px-4">
      <h1 className="truncate text-headline font-semibold text-ink">{children}</h1>
      {sub ? <div className="min-w-0 truncate font-mono text-xs text-ink-subtle">{sub}</div> : null}
    </div>
  );
}
