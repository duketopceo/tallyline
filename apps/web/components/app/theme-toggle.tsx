"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Appearance, THEME_LABELS } from "@tallyline/silver-lining";
import { Button } from "@tallyline/silver-lining/react";
import { APPEARANCE_EVENT, applyAppearance } from "@/lib/appearance-client";
import { resolvedMode } from "@/lib/appearance";
import { IconMonitor, IconMoon, IconSun } from "./icons";

type Mode = "system" | "light" | "dark";

const CHOICES: { mode: Mode; label: string; Icon: typeof IconSun }[] = [
  { mode: "system", label: "System", Icon: IconMonitor },
  { mode: "light", label: "Light", Icon: IconSun },
  { mode: "dark", label: "Dark", Icon: IconMoon },
];

// Palette quick-switch (command "Theme: ..."). Full control (high contrast,
// custom) lives in Settings > Appearance; every writer shares applyAppearance.
export function applyTheme(mode: Mode) {
  applyAppearance({ theme: mode });
}

function describe(a: Appearance): string {
  if (a.theme === "system") return "System";
  if (a.theme === "custom") return "Custom";
  return THEME_LABELS[a.theme];
}

/**
 * Theme control for the shell chrome (sidebar footer, rail, mobile drawer).
 * Popover with System, Light, Dark and a link to Appearance settings. When
 * high contrast or a custom theme is active the trigger shows that state and
 * choosing a mode replaces it.
 */
export function ThemeToggle({ initial, rail }: { initial: Appearance; rail: boolean }) {
  const [appearance, setAppearance] = useState<Appearance>(initial);
  const [open, setOpen] = useState(false);
  const [osLight, setOsLight] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setOsLight(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    const onChange = (e: Event) => setAppearance((e as CustomEvent<Appearance>).detail);
    document.addEventListener(APPEARANCE_EVENT, onChange);
    return () => {
      mq.removeEventListener("change", sync);
      document.removeEventListener(APPEARANCE_EVENT, onChange);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const btn = trigger.current;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const w = 176;
      const h = boxRef.current?.offsetHeight ?? 156;
      const left = rail ? r.right + 8 : r.left;
      const top = rail ? r.bottom - h : r.top - h - 4;
      setPos({
        left: Math.max(8, Math.min(left, window.innerWidth - w - 8)),
        top: Math.max(8, Math.min(top, window.innerHeight - h - 8)),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, rail]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (root.current?.contains(t) || boxRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const mode = useMemo(() => resolvedMode(appearance, osLight), [appearance, osLight]);
  const Icon =
    appearance.theme === "system" ? IconMonitor : mode === "light" ? IconSun : IconMoon;
  const state = describe(appearance);
  const active: Mode | null =
    appearance.theme === "system" || appearance.theme === "light" || appearance.theme === "dark"
      ? appearance.theme
      : null;

  const choose = (m: Mode) => {
    applyTheme(m);
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === "Escape") {
          // keep the mobile drawer's own Escape handler from also firing
          e.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
          return;
        }
        if (e.key === "Tab") {
          const box = boxRef.current;
          if (!box) return;
          const items = Array.from(box.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"));
          const first = items[0];
          const last = items[items.length - 1];
          const activeEl = document.activeElement;
          if (e.shiftKey) {
            if (activeEl === trigger.current) {
              e.preventDefault();
              last?.focus();
            } else if (activeEl === first) {
              e.preventDefault();
              trigger.current?.focus();
            }
          } else if (activeEl === trigger.current) {
            e.preventDefault();
            first?.focus();
          } else if (activeEl === last) {
            e.preventDefault();
            trigger.current?.focus();
          }
        }
      }}
    >
      <Button
        ref={trigger}
        variant="ghost"
        aria-expanded={open}
        aria-label={`Theme: ${state}`}
        title={`Theme: ${state}`}
        data-testid="theme-toggle"
        icon={<Icon size={16} aria-hidden className="shrink-0" />}
        onClick={() => setOpen((o) => !o)}
      >
        {!rail && state}
      </Button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={boxRef}
          data-shell-portal=""
          role="group"
          aria-label="Theme"
          data-testid="theme-popover"
          style={{ position: "fixed", top: pos?.top ?? -999, left: pos?.left ?? -999, visibility: pos ? "visible" : "hidden" }}
          className="sl-glass-popover sl-bezel-deco fixed z-[70] w-44 rounded-md p-1"
        >
          {CHOICES.map(({ mode: m, label, Icon: ChoiceIcon }) => (
            <Button
              key={m}
              variant={active === m ? "secondary" : "ghost"}
              aria-pressed={active === m}
              className="w-full justify-start focus-visible:-outline-offset-2"
              icon={<ChoiceIcon size={16} aria-hidden className="shrink-0" />}
              onClick={() => choose(m)}
            >
              {label}
              {active === m && <span className="sr-only">(current)</span>}
            </Button>
          ))}
          <hr className="my-1 border-lining-faint" />
          <Link
            href="/settings/appearance"
            onClick={() => setOpen(false)}
            className="flex h-8 items-center rounded-sm px-2 text-xs text-ink-subtle hover:bg-surface-3 hover:text-ink focus-visible:-outline-offset-2"
          >
            Appearance settings
          </Link>
        </div>,
        document.body,
      )}
    </div>
  );
}
