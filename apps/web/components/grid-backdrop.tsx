"use client";

import { useId } from "react";

/** A fading architectural grid, drawn with Silver Lining tokens. */
export function GridBackdrop({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const patternId = `${id}-grid`;
  const fadeId = `${id}-fade`;
  const maskId = `${id}-mask`;

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <defs>
        <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
          <path
            d="M 48 0 L 0 0 0 48"
            fill="none"
            stroke="var(--color-lining-faint)"
            strokeWidth="1"
          />
        </pattern>
        <radialGradient id={fadeId} cx="50%" cy="0%" r="82%">
          <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.7" />
          <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
        </radialGradient>
        <mask id={maskId}>
          <rect width="100%" height="100%" fill={`url(#${fadeId})`} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} mask={`url(#${maskId})`} />
    </svg>
  );
}
