"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/app/toast";
import type { ListIssue } from "@/components/issue-list-client";
import { Button, Checkbox, EmptyState } from "@tallyline/silver-lining/react";
import { PRIORITY_LABEL, STATE_LABEL } from "@/lib/format";

export function PlanNextCycle({
  candidates,
  cycleId,
  cycleLabel,
}: {
  candidates: ListIssue[];
  cycleId: string;
  cycleLabel: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const toggle = (key: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  async function assign() {
    if (busy || picked.size === 0) return;
    setBusy(true);
    const keys = [...picked];
    const results = await Promise.all(
      keys.map(async (key) => {
        try {
          const res = await fetch(`/api/issues/${encodeURIComponent(key)}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ cycleId }),
          });
          return res.ok ? null : key;
        } catch {
          return key;
        }
      }),
    );
    setBusy(false);
    const failed = results.filter((k): k is string => k !== null);
    const ok = keys.length - failed.length;
    if (ok > 0) toast.push({ message: `${ok} ${ok === 1 ? "issue" : "issues"} added to ${cycleLabel}` });
    if (failed.length > 0) toast.push({ error: true, message: `Not assigned: ${failed.join(", ")}` });
    setPicked(new Set(failed));
    router.refresh();
  }

  return (
    <section aria-label="Plan next cycle" className="shrink-0 border-t border-[var(--sl-gold-hairline)]">
      <div className="flex items-center gap-3 px-4 py-2">
        <h2 className="font-display text-body font-semibold text-ink">Plan next cycle</h2>
        <span className="text-xs text-ink-subtle">{cycleLabel}</span>
        <Button
          size="sm"
          variant="primary"
          className="ml-auto"
          onClick={() => void assign()}
          disabled={picked.size === 0}
          loading={busy}
          loadingLabel="Assigning"
        >
          {picked.size > 0 ? `Add ${picked.size} to ${cycleLabel}` : `Add to ${cycleLabel}`}
        </Button>
      </div>
      {candidates.length === 0 ? (
        <EmptyState compact title="Nothing to plan" reason="Nothing in todo or backlog is waiting for a cycle." />
      ) : (
        <ul className="max-h-64 divide-y divide-lining-faint overflow-y-auto border-t border-[var(--sl-gold-hairline)]">
          {candidates.map((i) => (
            <li key={i.key}>
              <div className="flex items-center gap-3 px-4 py-0.5 hover:bg-surface-2">
                <Checkbox
                  className="min-w-0 flex-1 items-center"
                  checked={picked.has(i.key)}
                  onChange={() => toggle(i.key)}
                  label={
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="font-mono text-micro text-ink-tertiary">{i.key}</span>
                      <span className="min-w-0 flex-1 truncate text-body text-ink">{i.title}</span>
                    </span>
                  }
                />
                <span className="font-mono text-micro tabular-nums text-ink-subtle">{STATE_LABEL[i.state] ?? i.state}</span>
                <span className="w-16 text-right font-mono text-micro text-ink-subtle">{PRIORITY_LABEL[i.priority] ?? i.priority}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
