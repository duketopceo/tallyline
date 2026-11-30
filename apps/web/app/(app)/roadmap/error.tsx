"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function RoadmapError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Roadmap" error={error} reset={reset} />;
}
