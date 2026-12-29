"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Input } from "@tallyline/silver-lining/react";
import type { PickerOption, PickerRequest } from "./picker";

export function PickerPopover({ req, close }: { req: PickerRequest; close: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [checked, setChecked] = useState<Set<string>>(
    () => new Set(req.options.filter((o) => o.checked).map((o) => o.id)),
  );
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? req.options.filter((o) => o.label.toLowerCase().includes(s)) : req.options;
  }, [q, req.options]);

  useEffect(() => {
    const r = req.anchor.getBoundingClientRect();
    const w = 248;
    const h = Math.min(360, 56 + req.options.length * 32);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const below = r.bottom + 4 + h <= window.innerHeight;
    setPos({ left, top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - h) });
  }, [req]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node) && !req.anchor.contains(e.target as Node)) close();
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [close, req.anchor]);

  function choose(o: PickerOption | undefined) {
    if (!o || o.disabled) return;
    if (req.multi) {
      setChecked((s) => {
        const n = new Set(s);
        if (n.has(o.id)) n.delete(o.id);
        else n.add(o.id);
        return n;
      });
      req.onSelect(o.id);
      return;
    }
    close();
    req.onSelect(o.id);
  }

  const activeIdx = Math.min(active, Math.max(0, shown.length - 1));
  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={req.title}
      style={{ position: "fixed", top: pos?.top ?? -999, left: pos?.left ?? -999, visibility: pos ? "visible" : "hidden" }}
      className="sl-glass-popover sl-bezel-deco fixed z-[70] w-[248px] overflow-hidden rounded-md"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          setActive(Math.min(activeIdx + 1, shown.length - 1));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setActive(Math.max(activeIdx - 1, 0));
        } else if (e.key === "Enter") {
          e.preventDefault();
          choose(shown[activeIdx]);
        }
      }}
    >
      <div className="border-b border-[var(--sl-gold-hairline)] p-1">
      <Input
        autoFocus
        label={`${req.title}, filter`}
        labelHidden
        size="sm"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        aria-controls={listId}
        aria-activedescendant={shown[activeIdx] ? `${listId}-${shown[activeIdx]!.id}` : undefined}
        placeholder={req.title}
      />
      </div>
      <ul id={listId} role="listbox" aria-label={req.title} aria-multiselectable={req.multi} className="max-h-[320px] overflow-y-auto p-1">
        {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-ink-subtle">No matches</li>}
        {shown.map((o, i) => (
          <li
            key={o.id}
            id={`${listId}-${o.id}`}
            role="option"
            tabIndex={-1}
            aria-selected={checked.has(o.id)}
            aria-disabled={o.disabled || undefined}
            onMouseMove={() => setActive(i)}
            onClick={() => choose(o)}
            className={`flex h-8 cursor-pointer items-center gap-2 border-l-2 px-2 text-body outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${i === activeIdx ? "border-l-accent bg-surface-2 text-ink" : "border-l-transparent text-ink-muted"} ${o.disabled ? "cursor-not-allowed opacity-50" : ""}`}
          >
            {o.icon}
            <span className="truncate">{o.label}</span>
            {checked.has(o.id) && <span aria-hidden className="ml-auto text-accent">✓</span>}
            {o.hint && !checked.has(o.id) && <kbd className="ml-auto font-mono text-micro text-ink-subtle">{o.hint}</kbd>}
          </li>
        ))}
      </ul>
    </div>
  );
}
