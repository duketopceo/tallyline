"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function OverviewError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="The overview" reset={reset} />;
}
