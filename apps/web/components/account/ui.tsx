"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Input } from "@tallyline/silver-lining/react";

// Shared pieces for the account-lifecycle screens (Settings > Account,
// Settings > Workspace, password reset, email verification). Token classes
// only; see docs/design/silver-lining.md.

export { dangerBtn, field, ghostBtn, labelCls, Panel, primaryBtn } from "@/components/kit-compat";
export { Notice } from "@tallyline/silver-lining/react";

export async function errorMessage(res: Response, fallback: string): Promise<string> {
  const d = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  return d?.error?.message ?? fallback;
}

/**
 * Typed confirmation for irreversible actions (Silver Lining section 7):
 * the confirm button stays disabled until the user types `expected` exactly.
 * Esc or Cancel closes and returns focus to the control that opened it.
 */
export function TypeToConfirm({
  title,
  expected,
  inputLabel,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  expected: string;
  inputLabel: string;
  confirmLabel: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: (typed: string) => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const [typed, setTyped] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const matches = typed.trim() === expected;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim px-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onSubmit={(e) => {
          e.preventDefault();
          if (matches && !busy) onConfirm(typed.trim());
        }}
        className="w-full max-w-md rounded-md border border-lining bg-surface-1 p-5"
      >
        <h2 id={titleId} className="text-sm font-semibold text-ink">
          {title}
        </h2>
        <div className="mt-2 space-y-2 text-[13px] text-ink-muted">{children}</div>
        <div className="mt-4">
          <Input
            id={inputId}
            ref={inputRef}
            label={inputLabel}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        </div>
        {error && (
          <p role="alert" className="mt-3 text-[13px] text-urgent">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="danger" solid disabled={!matches} loading={busy ?? false} loadingLabel="Working…">
            {confirmLabel}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
