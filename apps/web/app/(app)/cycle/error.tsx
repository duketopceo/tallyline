"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function CycleError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Cycle" reset={reset} />;
}
