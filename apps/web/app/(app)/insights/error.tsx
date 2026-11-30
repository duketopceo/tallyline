"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function InsightsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Insights" reset={reset} />;
}
