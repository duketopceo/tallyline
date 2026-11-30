"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ActivityError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Activity" reset={reset} />;
}
