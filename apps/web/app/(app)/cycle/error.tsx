"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function CycleError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Cycle" error={error} reset={reset} />;
}
