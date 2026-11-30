"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function CyclesSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Cycles" reset={reset} />;
}
