"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "./button.tsx";
import { cx, DECO_BEZEL, FOCUS_RING, TRANSITION_COLORS } from "./shared.ts";

export interface MenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  /** status-urgent text. */
  destructive?: boolean;
  disabled?: boolean;
}

export interface MenuProps {
  /** Text of the trigger button, which is also its accessible name. */
  label: ReactNode;
  items: MenuItem[];
  variant?: ButtonVariant;
  align?: "start" | "end";
  className?: string;
}

const TYPEAHEAD_RESET_MS = 600;
// At most one menu is open: opening announces itself and every other menu closes.
const OPEN_EVENT = "sl-menu-open";

/**
 * Popover menu. Arrow keys move, Home and End jump, typing jumps to a label, Enter
 * or Space chooses, Esc closes and returns focus to the trigger. Opens on the sheet
 * duration with a short opacity and translate settle.
 */
export function Menu({ label, items, variant = "secondary", align = "start", className }: MenuProps) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typed = useRef({ text: "", at: 0 });

  const enabled = useCallback((from: number, step: 1 | -1): number => {
    for (let i = 1; i <= items.length; i++) {
      const idx = (from + step * i + items.length * i) % items.length;
      if (!items[idx]?.disabled) return idx;
    }
    return from;
  }, [items]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }, []);

  const openAt = useCallback((index: number) => {
    document.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: uid }));
    setActive(index);
    setOpen(true);
  }, [uid]);

  // items can shrink while the menu is open
  const current = Math.min(active, Math.max(items.length - 1, 0));
  useEffect(() => {
    if (open) itemRefs.current[current]?.focus();
  }, [open, current]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onOther = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== uid) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener(OPEN_EVENT, onOther);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener(OPEN_EVENT, onOther);
    };
  }, [open, uid]);

  function firstEnabled(): number {
    const first = items.findIndex((i) => !i.disabled);
    return first < 0 ? 0 : first;
  }

  function onTriggerKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openAt(e.key === "ArrowDown" ? firstEnabled() : enabled(0, -1));
    }
  }

  function onListKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => enabled(a, 1));
        return;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => enabled(a, -1));
        return;
      case "Home":
        e.preventDefault();
        setActive(firstEnabled());
        return;
      case "End":
        e.preventDefault();
        setActive(enabled(0, -1));
        return;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close(true);
        return;
      case "Tab":
        close(false);
        return;
      default:
    }
    if (e.key.length === 1 && e.key !== " ") {
      e.preventDefault();
      const now = Date.now();
      const t = typed.current;
      t.text = now - t.at > TYPEAHEAD_RESET_MS ? e.key.toLowerCase() : t.text + e.key.toLowerCase();
      t.at = now;
      const hit = items.findIndex((i) => !i.disabled && i.label.toLowerCase().startsWith(t.text));
      if (hit >= 0) setActive(hit);
    }
  }

  function choose(item: MenuItem) {
    if (item.disabled) return;
    close(true);
    item.onSelect();
  }

  return (
    <span ref={root} data-sl-control="menu" className={cx("relative inline-flex", className)}>
      <Button
        ref={trigger}
        id={`${uid}-trigger`}
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        onClick={() => (open ? close(false) : openAt(firstEnabled()))}
        onKeyDown={onTriggerKey}
      >
        {label}
      </Button>
      {open ? (
        <div
          id={`${uid}-list`}
          role="menu"
          aria-labelledby={`${uid}-trigger`}
          onKeyDown={onListKey}
          className={cx(
            DECO_BEZEL,
            "sl-glass-overlay shadow-glass border-[var(--sl-gold-hairline)] absolute top-full z-40 mt-1 min-w-40 rounded-md py-1",
            "opacity-100 transition-[opacity,translate] duration-(--sl-duration-sheet) ease-standard starting:opacity-0 starting:translate-y-1 motion-reduce:transition-none",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {items.map((item, i) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={i === current ? 0 : -1}
              aria-disabled={item.disabled || undefined}
              data-sl-control="menu-item"
              data-active={i === current || undefined}
              onClick={() => choose(item)}
              onPointerMove={() => !item.disabled && setActive(i)}
              className={cx(
                "flex h-8 w-full items-center border-l-2 border-l-transparent px-3 text-left text-body max-[480px]:h-11 pointer-coarse:h-11",
                item.destructive ? "text-urgent" : "text-ink-muted",
                "hover:bg-surface-3 data-active:border-l-accent data-active:bg-surface-3 aria-disabled:pointer-events-none aria-disabled:text-ink-disabled",
                TRANSITION_COLORS,
                FOCUS_RING,
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}
