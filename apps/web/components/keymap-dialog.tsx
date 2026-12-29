"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@tallyline/silver-lining/react";
import { useActions } from "@/components/app/actions";

interface Binding {
  keys: string;
  action: string;
  context?: string;
}

const STATIC: { name: string; bindings: Binding[] }[] = [
  {
    name: "Global",
    bindings: [
      { keys: "⌘K / ctrl+k", action: "command palette (every action)" },
      { keys: ":", action: "command mode (in palette)" },
      { keys: "?", action: "this overlay" },
      { keys: "⌘Z / ctrl+z", action: "undo the last change" },
      { keys: "esc", action: "close the top layer, focus returns" },
      { keys: "j / k", action: "move down / up" },
      { keys: "shift+j / shift+k", action: "extend selection" },
    ],
  },
  {
    name: "Command mode (:)",
    bindings: [
      { keys: ":state KEY STATE", action: "walk issue to state (legal path)" },
      { keys: ":done KEY", action: "shortcut for state done" },
      { keys: ":start KEY", action: "shortcut for in_progress" },
      { keys: ":assign KEY me|member|agent", action: "assign issue" },
      { keys: ":comment KEY text…", action: "post a comment" },
      { keys: ":open KEY", action: "jump to issue" },
    ],
  },
];

export function KeymapDialog({ onClose }: { onClose: () => void }) {
  const open = true;
  const setOpen = (v: boolean) => { if (!v) onClose(); };
  const [filter, setFilter] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const registry = useActions();
  const all = useMemo(() => {
    const m = new Map<string, Binding[]>();
    for (const a of registry) if (a.keys) m.set(a.group, [...(m.get(a.group) ?? []), { keys: a.keys, action: a.label }]);
    return [...[...m.entries()].map(([name, bindings]) => ({ name, bindings })), ...STATIC];
  }, [registry]);
  const groups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return all;
    return all.map((g) => ({
      ...g,
      bindings: g.bindings.filter(
        (b) =>
          b.keys.toLowerCase().includes(q) || b.action.toLowerCase().includes(q),
      ),
    })).filter((g) => g.bindings.length > 0);
  }, [filter, all]);

  return (
    <div
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-start justify-center bg-overlay pt-[12vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className="sl-glass-overlay sl-bezel-deco relative w-full max-w-md overflow-hidden rounded-md max-sm:mx-2">
        <div className="border-b border-[var(--sl-gold-hairline)] p-3">
        <Input
          ref={inputRef}
          label="Filter keyboard shortcuts"
          labelHidden
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="filter bindings…"
          className="font-mono focus-visible:-outline-offset-2"
        />
        </div>
        <div className="scroll-quiet max-h-[55vh] overflow-y-auto p-3">
          {groups.map((g) => (
            <div key={g.name} className="mb-3 last:mb-0">
              <p className="px-2 pb-1 font-mono text-micro uppercase tracking-[0.12em] text-ink-subtle">
                {g.name}
              </p>
              <ul>
                {g.bindings.map((b, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between rounded-sm px-2 py-1 text-xs text-ink-muted"
                  >
                    <kbd className="font-mono text-micro uppercase tracking-[0.08em] text-ink">{b.keys}</kbd>
                    <span className="text-ink-subtle">{b.action}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {groups.length === 0 && (
            <p className="px-2 py-6 text-center text-xs text-ink-tertiary">
              no bindings match
            </p>
          )}
        </div>
        <div className="border-t border-[var(--sl-gold-hairline)] px-3 py-1.5 font-mono text-micro uppercase tracking-[0.08em] text-ink-tertiary">
          <kbd>esc</kbd> close
        </div>
      </div>
    </div>
  );
}
