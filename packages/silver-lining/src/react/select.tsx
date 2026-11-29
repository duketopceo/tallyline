import { useId, type ReactNode, type SelectHTMLAttributes } from "react";
import { describedBy, FieldShell, fieldClass } from "./field.tsx";
import { cx, type Size } from "./shared.ts";

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label: string;
  labelHidden?: boolean;
  helper?: ReactNode;
  error?: string | null;
  size?: Size;
}

/** The platform select with the input chrome and a chevron. Options use the platform picker. */
export function Select({ label, labelHidden, helper, error, size = "md", id, className, children, ...rest }: SelectProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell id={fieldId} label={label} labelHidden={labelHidden} helper={helper} error={error}>
      <span className="relative block">
        <select
          {...rest}
          id={fieldId}
          data-sl-control="select"
          aria-invalid={error ? true : rest["aria-invalid"]}
          aria-describedby={describedBy(fieldId, helper, error, rest["aria-describedby"])}
          className={cx(fieldClass({ size, invalid: Boolean(error) }), "appearance-none pr-8", className)}
        >
          {children}
        </select>
        <svg
          aria-hidden
          viewBox="0 0 16 16"
          className="pointer-events-none absolute right-2.5 top-1/2 size-3 -translate-y-1/2 fill-none stroke-ink-subtle"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 6l5 5 5-5" />
        </svg>
      </span>
    </FieldShell>
  );
}
