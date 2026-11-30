"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function InsightsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Insights" error={error} reset={reset} />;
}
