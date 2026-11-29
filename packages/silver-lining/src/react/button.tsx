import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode, Ref } from "react";
import { cx, FOCUS_RING, TOUCH_HIT, TRANSITION_COLORS, type Size } from "./shared.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BASE =
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed",
  secondary: "border border-lining text-ink hover:border-lining-strong active:bg-surface-2",
  ghost: "text-ink-subtle hover:bg-surface-1 hover:text-ink active:bg-surface-2",
  danger: "border border-lining text-urgent hover:border-lining-strong active:bg-surface-2",
};

// Inside a confirmation dialog the danger button is the one solid red fill.
const DANGER_SOLID = "border border-transparent bg-urgent text-on-accent hover:bg-urgent active:bg-urgent";

const SIZE: Record<Size, string> = {
  sm: "h-7 px-2.5 py-1",
  md: "h-8 px-3 py-1.5",
};

// Kit buttons use aria-disabled so they stay focusable. The native :disabled styles cover
// legacy class-string call sites that still set the disabled attribute.
const DISABLED =
  "aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled";

export interface ButtonStyle {
  variant?: ButtonVariant;
  size?: Size;
  /** Danger only: solid urgent fill, for the confirm button of a confirmation dialog. */
  solid?: boolean;
}

/** Class list of a kit button. Exported so legacy class-string call sites can adopt it. */
export function buttonClass({ variant = "secondary", size = "md", solid = false }: ButtonStyle = {}): string {
  return cx(
    BASE,
    TOUCH_HIT,
    TRANSITION_COLORS,
    FOCUS_RING,
    SIZE[size],
    variant === "danger" && solid ? DANGER_SOLID : VARIANT[variant],
    DISABLED,
  );
}

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled">, ButtonStyle {
  /** Stays focusable and keeps its width; aria-disabled, not the disabled attribute. */
  disabled?: boolean;
  /** Width and height unchanged, label swapped for `loadingLabel`, clicks ignored. */
  loading?: boolean;
  loadingLabel?: string;
  /** 16px leading icon, from components/app/icons only. */
  icon?: ReactNode;
  /** Trailing keycap hint, for example the shortcut. */
  kbd?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = "secondary",
  size = "md",
  solid,
  disabled = false,
  loading = false,
  loadingLabel = "Working…",
  icon,
  kbd,
  type = "button",
  className,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const inert = disabled || loading;
  // Only an inert button carries a handler of its own, so an enabled Button with no
  // onClick renders from a server component. preventDefault also blocks implicit form
  // submission through a submit button.
  const swallow = (e: MouseEvent<HTMLButtonElement>) => e.preventDefault();
  const content = (
    <>
      {icon ? <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center">{icon}</span> : null}
      {children}
      {kbd ? <kbd className="font-mono text-micro text-current opacity-70">{kbd}</kbd> : null}
    </>
  );
  return (
    <button
      {...rest}
      type={type}
      data-sl-control="button"
      data-variant={variant}
      data-size={size}
      aria-disabled={inert || undefined}
      aria-busy={loading || undefined}
      onClick={inert ? swallow : onClick}
      className={cx(buttonClass({ variant, size, ...(solid === undefined ? {} : { solid }) }), loading && "relative", className)}
    >
      {loading ? (
        <>
          <span aria-hidden className="invisible inline-flex items-center gap-2">
            {content}
          </span>
          <span className="absolute inset-0 inline-flex items-center justify-center motion-safe:animate-pulse">
            {loadingLabel}
          </span>
        </>
      ) : (
        content
      )}
    </button>
  );
}

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement>, ButtonStyle {
  icon?: ReactNode;
}

/** A link that looks like a button: navigation, not an action. */
export function ButtonLink({ variant = "secondary", size = "md", solid, icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <a
      {...rest}
      data-sl-control="button"
      data-variant={variant}
      data-size={size}
      className={cx(buttonClass({ variant, size, ...(solid === undefined ? {} : { solid }) }), className)}
    >
      {icon ? <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center">{icon}</span> : null}
      {children}
    </a>
  );
}
