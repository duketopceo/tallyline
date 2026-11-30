"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function OverviewError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="The overview" error={error} reset={reset} />;
}
