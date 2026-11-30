import { useId, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { describedBy, FieldShell, fieldClass } from "./field.tsx";
import { cx } from "./shared.ts";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  labelHidden?: boolean;
  helper?: ReactNode;
  error?: string | null;
  /** React 19 passes `ref` as a prop: it lands on the textarea itself. */
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({ label, labelHidden, helper, error, id, className, rows = 3, ref, ...rest }: TextareaProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell id={fieldId} label={label} labelHidden={labelHidden} helper={helper} error={error}>
      <textarea
        {...rest}
        ref={ref}
        id={fieldId}
        rows={Math.max(3, rows)}
        data-sl-control="textarea"
        aria-invalid={error ? true : rest["aria-invalid"]}
        aria-describedby={describedBy(fieldId, helper, error, rest["aria-describedby"])}
        className={cx(fieldClass({ invalid: Boolean(error) }), "h-auto resize-y py-1.5", className)}
      />
    </FieldShell>
  );
}
