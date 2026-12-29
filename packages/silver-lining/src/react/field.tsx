import type { ReactNode } from "react";
import { cx, FIELD_FOCUS, TRANSITION_COLORS, type Size } from "./shared.ts";

/** Label above a field: caption size, never a placeholder. */
export const labelClass = "block text-xs font-medium text-ink-subtle";

const CHROME =
  "min-w-0 w-full rounded-sm border bg-surface-1 text-body text-ink placeholder:text-ink-tertiary read-only:cursor-default disabled:border-lining-faint disabled:text-ink-disabled";

/** Class list of a text-like field. Exported so legacy class-string call sites can adopt it. */
export function fieldClass({ size = "md", invalid = false }: { size?: Size; invalid?: boolean } = {}): string {
  return cx(
    CHROME,
    size === "sm" ? "h-7" : "h-8",
    // touch layouts: a 44 px target (an input cannot carry the inset hit-region pseudo-element)
    "max-[480px]:min-h-11 pointer-coarse:min-h-11",
    "px-2.5",
    invalid ? "border-urgent hover:border-urgent" : "border-lining hover:border-lining-strong",
    TRANSITION_COLORS,
    FIELD_FOCUS,
  );
}

export interface FieldShellProps {
  id: string;
  label: string;
  labelHidden?: boolean | undefined;
  helper?: ReactNode;
  error?: string | null | undefined;
  children: ReactNode;
}

export function describedBy(
  id: string,
  helper: ReactNode,
  error: string | null | undefined,
  external?: string,
): string | undefined {
  const ids = [error ? `${id}-error` : null, helper ? `${id}-helper` : null, external].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

/** Label, control and the helper or error line under it. Shared by input, textarea and select. */
export function FieldShell({ id, label, labelHidden, helper, error, children }: FieldShellProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className={cx(labelClass, labelHidden && "sr-only")}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-urgent">
          {error}
        </p>
      ) : null}
      {helper ? (
        <p id={`${id}-helper`} className="text-xs text-ink-subtle">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
