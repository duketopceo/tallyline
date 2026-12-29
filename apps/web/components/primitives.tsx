import type { ActorRef } from "@/lib/actors";
import { Assignee, Glint } from "./app/ui";

// DESIGN.md signature primitives — the "silver lining" system.
// Sparkle = agent provenance ONLY. Render it where an agent acted, never as decoration.

export function Sparkle({
  size = 12,
  label = "agent involved",
}: {
  size?: 12 | 16 | 20;
  label?: string;
}) {
  return <Glint size={size} label={label} />;
}

export { PriorityGlyph as PriorityIcon, StateDot, StatePill } from "./app/ui";

export function LabelChip({
  label,
}: {
  label: { id: string; name: string; color: string };
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-lining-faint bg-surface-2 px-1.5 py-px font-mono text-micro text-ink-subtle">
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: label.color }}
      />
      {label.name}
    </span>
  );
}

export function Avatar({ actor }: { actor?: ActorRef | undefined }) {
  return <Assignee type={actor?.kind} name={actor?.name ?? null} />;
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
      className="shrink-0 font-mono text-micro text-ink-tertiary"
      title={new Date(iso).toLocaleString()}
    >
      {relativeTime(iso)}
    </span>
  );
}
