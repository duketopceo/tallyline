import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cx, FOCUS_RING, TOUCH_HIT, TRANSITION_COLORS, type Size } from "./shared.ts";

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "disabled" | "children"> {
  /** Required accessible name. Shown with the shortcut in a tooltip on hover and keyboard focus. */
  label: string;
  /** The 16px icon, from components/app/icons only. */
  icon: ReactNode;
  shortcut?: string;
  size?: Size;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
  label,
  icon,
  shortcut,
  size = "md",
  disabled = false,
  type = "button",
  className,
  onClick,
  ...rest
}: IconButtonProps) {
  return (
    <span className="group relative inline-flex">
      <button
        {...rest}
        type={disabled ? "button" : type}
        aria-label={label}
        aria-keyshortcuts={shortcut}
        aria-disabled={disabled || undefined}
        data-sl-control="icon-button"
        data-size={size}
        onClick={disabled ? undefined : onClick}
        className={cx(
          "inline-flex shrink-0 items-center justify-center rounded-sm text-ink-subtle hover:bg-surface-1 hover:text-ink active:bg-surface-2",
          "aria-disabled:pointer-events-none aria-disabled:text-ink-disabled",
          size === "sm" ? "size-7" : "size-8",
          TOUCH_HIT,
          TRANSITION_COLORS,
          FOCUS_RING,
          className,
        )}
      >
        <span aria-hidden className="inline-flex size-4 items-center justify-center">
          {icon}
        </span>
      </button>
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute left-1/2 top-full z-40 mt-1 -translate-x-1/2 whitespace-nowrap rounded-sm bg-surface-2 px-2 py-1 text-xs text-ink shadow-tooltip",
          // display, not opacity: a closed tooltip takes no layout, so a button near the right
          // edge never widens the page on a narrow screen
          "hidden group-hover:block group-has-[:focus-visible]:block",
        )}
      >
        {label}
        {shortcut ? <kbd className="ml-2 font-mono text-micro text-ink-subtle">{shortcut}</kbd> : null}
      </span>
    </span>
  );
}
