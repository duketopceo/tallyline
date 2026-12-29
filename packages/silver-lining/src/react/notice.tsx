import type { ReactNode } from "react";
import { cx } from "./shared.ts";

export type NoticeTone = "error" | "attention" | "healthy";

const TONE_TEXT: Record<NoticeTone, string> = {
  error: "text-urgent",
  attention: "text-attention",
  healthy: "text-healthy",
};
const TONE_BORDER: Record<NoticeTone, string> = {
  error: "border-lining-bright border-l-urgent",
  attention: "border-lining-bright border-l-attention",
  healthy: "border-lining border-l-healthy",
};
const TONE_GLYPH: Record<NoticeTone, string> = { error: "✕", attention: "!", healthy: "✓" };

export interface NoticeProps {
  tone: NoticeTone;
  title: string;
  children?: ReactNode;
}

/** Inline status message: an alert unless healthy. Status is never colour alone: a glyph and the title ride along. */
export function Notice({ tone, title, children }: NoticeProps) {
  return (
    <div
      role={tone === "healthy" ? "status" : "alert"}
      data-sl-control="notice"
      data-tone={tone}
      className={cx("rounded-md border border-l-2 bg-surface-1 p-4", TONE_BORDER[tone])}
    >
      <p className={cx("flex items-center gap-2 text-body font-semibold", TONE_TEXT[tone])}>
        <span aria-hidden className="font-mono">
          {TONE_GLYPH[tone]}
        </span>
        {title}
      </p>
      {children ? <div className="mt-2 text-body text-ink-muted">{children}</div> : null}
    </div>
  );
}
