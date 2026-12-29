"use client";

import { useEffect, useId, useRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cx, TRANSITION_COLORS } from "./shared.ts";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "children"> {
  /** Required, and part of the hit region. */
  label: ReactNode;
  description?: ReactNode;
  indeterminate?: boolean;
}

/** 16px box, 3:1 control border, accent fill when checked. Space toggles (native input). */
export function Checkbox({ label, description, indeterminate = false, id, className, disabled, ...rest }: CheckboxProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label
      htmlFor={fieldId}
      data-sl-control="checkbox"
      className={cx("flex min-h-8 items-start gap-2 py-1 text-body text-ink max-[480px]:min-h-11 pointer-coarse:min-h-11", disabled && "text-ink-disabled", className)}
    >
      <span className="relative mt-0.5 inline-flex size-4 shrink-0">
        <input
          {...rest}
          ref={ref}
          id={fieldId}
          type="checkbox"
          disabled={disabled}
          aria-describedby={description ? `${fieldId}-d` : undefined}
          className={cx(
            "peer absolute inset-0 size-4 cursor-pointer appearance-none rounded-xs border border-control bg-surface-1 checked:border-accent checked:bg-accent indeterminate:border-accent indeterminate:bg-accent focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border-lining-faint disabled:checked:bg-surface-3",
            TRANSITION_COLORS,
          )}
        />
        <span aria-hidden className={cx("pointer-events-none absolute inset-0 peer-checked:[&>svg]:opacity-100", TRANSITION_COLORS)}>
          <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-on-accent opacity-0" strokeWidth={2} strokeLinecap="square" strokeLinejoin="miter">
            <path d="M3.5 8.25l2.75 2.75L12.5 4.5" />
          </svg>
        </span>
        {indeterminate ? (
          <svg aria-hidden viewBox="0 0 16 16" className="pointer-events-none absolute inset-0 size-4 stroke-on-accent" strokeWidth={2} strokeLinecap="round">
            <path d="M4 8h8" />
          </svg>
        ) : null}
      </span>
      <span className="min-w-0">
        {label}
        {description ? (
          <span id={`${fieldId}-d`} className="block text-xs text-ink-subtle">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
