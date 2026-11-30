"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ActivityError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Activity" error={error} reset={reset} />;
}
