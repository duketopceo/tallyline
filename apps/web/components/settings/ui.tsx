"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Checkbox } from "@tallyline/silver-lining/react";
import { armSecretExpiry, secretTestId } from "@/lib/secret-expiry";
import { apiFailure } from "@/lib/secrets-key";
import { SettingsHeader } from "@/components/settings/settings-header";

export { Notice } from "@tallyline/silver-lining/react";

export function PageHeader({ title, meta }: { title: string; meta?: string }) {
  return <SettingsHeader title={title} meta={meta} />;
}

export async function errorMessage(res: Response, fallback: string): Promise<string> {
  return (await apiFailure(res, fallback)).message;
}

export function ConfirmDialog({
  title,
  confirmLabel,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Esc closes and focus returns to the control that opened the dialog
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay px-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="sl-glass-overlay sl-bezel-deco relative w-full max-w-sm overflow-hidden rounded-md p-5"
      >
        <h2 id="confirm-title" className="font-display text-sm font-semibold">
          {title}
        </h2>
        <div className="mt-2 text-sm text-ink-subtle">{children}</div>
        <div className="mt-4 flex justify-end gap-2">
          <Button ref={cancelRef} onClick={onCancel} className="focus-visible:-outline-offset-2">
            cancel
          </Button>
          <Button variant="danger" solid onClick={onConfirm} className="focus-visible:-outline-offset-2">
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

// Plaintext credentials are shown exactly once. The value lives only in this
// component's state; dismissing it drops the last reference.
export function SecretReveal({
  label,
  value,
  onDismiss,
}: {
  label: string;
  value: string;
  onDismiss: () => void;
}) {
  // latest callback without re-arming the timer on every parent render
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => armSecretExpiry(document, () => dismissRef.current()), []);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopyFailed(true);
    }
  }
  return (
    <div
      role="status"
      aria-label={`${label} created`}
      className="mt-4 rounded-md border-x-4 border-y-2 border-attention bg-surface-2 p-4"
    >
      <p className="text-sm font-medium text-ink">
        Copy this {label} now. It is shown once and cannot be retrieved later.
      </p>
      <p
        data-testid={secretTestId(process.env.NODE_ENV)}
        className="mt-2 select-all break-all rounded-sm border border-lining bg-surface-1 px-3 py-2 font-mono text-xs text-ink"
      >
        {value}
      </p>
      {copyFailed && (
        <p className="mt-2 text-xs text-ink-subtle">
          Clipboard unavailable — select the value above and copy it manually.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <Button variant="primary" onClick={copy}>
          {copied ? "Copied" : `Copy ${label}`}
        </Button>
        <Button onClick={onDismiss}>I have saved it</Button>
      </div>
    </div>
  );
}

export type Scope = "read" | "write";

// Read-only is the visible default; write is an explicit, labelled opt-in.
export function ScopePicker({
  name,
  value,
  onChange,
}: {
  name: string;
  value: Scope[];
  onChange: (v: Scope[]) => void;
}) {
  const write = value.includes("write");
  return (
    <fieldset className="mt-4">
      <legend className="font-mono text-micro uppercase tracking-[0.4px] text-ink-subtle">Scopes</legend>
      <Checkbox
        name={`${name}-read`}
        checked
        disabled
        readOnly
        label={
          <>
            read{" "}
            <span className="font-mono text-micro uppercase tracking-wider text-healthy">default</span>
          </>
        }
        description="View issues, comments, cycles and events. Always included."
      />
      <Checkbox
        name={`${name}-write`}
        checked={write}
        onChange={(e) => onChange(e.target.checked ? ["read", "write"] : ["read"])}
        label="write"
        description="Create and change issues and post comments. Leave off unless needed."
      />
    </fieldset>
  );
}

export function ScopeBadges({ scopes }: { scopes: string[] }) {
  return (
    <span className="inline-flex gap-1">
      {scopes.map((s) => (
        <span
          key={s}
          className={`rounded-full border px-2 py-0.5 font-mono text-micro uppercase ${
            s === "write"
              ? "border-attention text-attention"
              : "border-lining text-ink-subtle"
          }`}
        >
          {s}
        </span>
      ))}
    </span>
  );
}

// relative within 7 days ("2h ago"), absolute after; absolute on hover
export function relTime(v: string): string {
  const diff = Date.now() - new Date(v).getTime();
  const future = diff < 0;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60_000);
  if (abs < 7 * 86_400_000) {
    const text =
      min < 1 ? "just now" : min < 60 ? `${min}m` : min < 1440 ? `${Math.round(min / 60)}h` : `${Math.round(min / 1440)}d`;
    if (text === "just now") return text;
    return future ? `in ${text}` : `${text} ago`;
  }
  return new Date(v).toLocaleDateString();
}

export function Time({ value, empty = "never" }: { value: string | null; empty?: string }) {
  if (!value) return <span className="tabular-nums">{empty}</span>;
  return (
    <time dateTime={value} title={new Date(value).toLocaleString()} className="tabular-nums">
      {relTime(value)}
    </time>
  );
}

export const fmtDate = (v: string | null): string => (v ? relTime(v) : "never");

// Reversible actions get an Undo toast instead of a confirm (silver-lining §7)
export function UndoToast({
  message,
  onUndo,
}: {
  message: string;
  onUndo: () => void;
}) {
  return (
    <div
      role="status"
      className="sl-glass-popover fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-md px-4 py-2 text-sm text-ink"
    >
      <span>{message}</span>
      <Button size="sm" onClick={onUndo} className="focus-visible:-outline-offset-2">
        Undo
      </Button>
    </div>
  );
}

export function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mb-3 rounded-sm border-x-2 border-y border-urgent bg-surface-1 px-3 py-2 text-sm text-urgent"
    >
      {message}
    </p>
  );
}
