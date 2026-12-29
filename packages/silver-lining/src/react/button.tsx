import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cx, FOCUS_RING, PRESS, SPECULAR_RIM, TOUCH_HIT, TRANSITION_COLORS, type Size } from "./shared.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BASE =
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium";

const VARIANT: Record<ButtonVariant, string> = {
  primary: cx(
    "border border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover active:border-accent-pressed active:bg-accent-pressed",
    SPECULAR_RIM,
  ),
  secondary: cx(
    "border border-lining bg-surface-2 text-ink hover:border-[var(--sl-gold-hairline)] hover:bg-surface-3 active:bg-surface-4",
    SPECULAR_RIM,
  ),
  ghost: "text-ink-subtle hover:bg-surface-2 hover:text-ink active:bg-surface-3",
  danger: cx("border border-lining text-urgent hover:border-urgent hover:bg-urgent-soft active:bg-urgent-soft", SPECULAR_RIM),
};

// Inside a confirmation dialog the danger button is the one solid red fill.
const DANGER_SOLID = cx("border border-transparent bg-urgent text-on-accent hover:bg-urgent active:bg-urgent", SPECULAR_RIM);

// The sheen is a background-image class outside Tailwind's layers, so Button also omits
// the class when inert rather than depending on the bg-none utility winning the cascade.
const PRIMARY_SHEEN = "sl-sheen-gold";
const PRIMARY_SHEEN_CLEAR = "aria-disabled:bg-none disabled:bg-none";

const SIZE: Record<Size, string> = {
  sm: "h-7 px-2.5 py-1",
  md: "h-8 px-3 py-1.5",
};

// Kit buttons use aria-disabled so they stay focusable. The native :disabled styles cover
// legacy class-string call sites that still set the disabled attribute.
const DISABLED =
  "aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled aria-disabled:after:hidden disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled disabled:after:hidden";

export interface ButtonStyle {
  variant?: ButtonVariant;
  size?: Size;
  /** Danger only: solid urgent fill, for the confirm button of a confirmation dialog. */
  solid?: boolean;
  /** Primary only: decorative burnished-gold sheen. Turn off on flat editorial surfaces. */
  sheen?: boolean;
}

/** Class list of a kit button. Exported so legacy class-string call sites can adopt it. */
export function buttonClass({ variant = "secondary", size = "md", solid = false, sheen = true }: ButtonStyle = {}): string {
  return cx(
    BASE,
    TOUCH_HIT,
    PRESS,
    TRANSITION_COLORS,
    FOCUS_RING,
    SIZE[size],
    variant === "danger" && solid ? DANGER_SOLID : VARIANT[variant],
    variant === "primary" && sheen ? PRIMARY_SHEEN : null,
    variant === "primary" ? PRIMARY_SHEEN_CLEAR : null,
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
  solid = false,
  sheen = true,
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
      // an inert button never submits a form and carries no handler, so it also renders from a server component
      type={inert ? "button" : type}
      data-sl-control="button"
      data-variant={variant}
      data-size={size}
      aria-disabled={inert || undefined}
      aria-busy={loading || undefined}
      onClick={inert ? undefined : onClick}
      className={cx(buttonClass({ variant, size, solid, sheen: sheen && !inert }), loading && "relative", className)}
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
export function ButtonLink({ variant = "secondary", size = "md", solid = false, sheen = true, icon, className, children, ...rest }: ButtonLinkProps) {
  const ariaDisabled = rest["aria-disabled"] === true || rest["aria-disabled"] === "true";
  return (
    <a
      {...rest}
      data-sl-control="button"
      data-variant={variant}
      data-size={size}
      className={cx(buttonClass({ variant, size, solid, sheen: sheen && !ariaDisabled }), className)}
    >
      {icon ? <span aria-hidden className="inline-flex size-4 shrink-0 items-center justify-center">{icon}</span> : null}
      {children}
    </a>
  );
}
