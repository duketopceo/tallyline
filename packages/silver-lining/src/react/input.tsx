import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { describedBy, FieldShell, fieldClass } from "./field.tsx";
import { cx, type Size } from "./shared.ts";

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  /** Required. Labels are never placeholders. */
  label: string;
  /** Visually hidden label for toolbar fields. The name stays in the accessibility tree. */
  labelHidden?: boolean;
  helper?: ReactNode;
  /** Validation message. Validate on blur, then pass the message here. */
  error?: string | null;
  size?: Size;
  ref?: Ref<HTMLInputElement>;
}

export function Input({ label, labelHidden, helper, error, size = "md", id, className, ...rest }: InputProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell id={fieldId} label={label} labelHidden={labelHidden} helper={helper} error={error}>
      <input
        {...rest}
        id={fieldId}
        data-sl-control="input"
        aria-invalid={error ? true : rest["aria-invalid"]}
        aria-describedby={describedBy(fieldId, helper, error, rest["aria-describedby"])}
        className={cx(fieldClass({ size, invalid: Boolean(error) }), className)}
      />
    </FieldShell>
  );
}
