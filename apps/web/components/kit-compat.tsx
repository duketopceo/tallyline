"use client";

import { useId, type ReactNode } from "react";
import { buttonClass, fieldClass, labelClass, Section } from "@tallyline/silver-lining/react";

// Class-string adapters over the Silver Lining kit for call sites that still put a
// class on a raw element. They exist so settings/ui.tsx and account/ui.tsx stop
// duplicating control styling; U9 and U10 move those call sites onto kit components,
// and this file goes away with the last one.
export const field = `mt-1 ${fieldClass()}`;
export const labelCls = `mt-4 ${labelClass}`;
export const primaryBtn = buttonClass({ variant: "primary" });
export const ghostBtn = buttonClass({ variant: "secondary" });
export const dangerBtn = buttonClass({ variant: "danger" });

/** Hairline section. `id` is optional; the heading labels the region either way. */
export function Panel({
  title,
  hint,
  children,
  id,
  tone,
}: {
  title: string;
  hint?: ReactNode;
  children?: ReactNode;
  id?: string;
  tone?: "danger";
}) {
  const fallback = useId();
  return (
    <Section title={title} hint={hint} id={id ?? fallback} tone={tone === "danger" ? "danger" : "default"}>
      {children}
    </Section>
  );
}
