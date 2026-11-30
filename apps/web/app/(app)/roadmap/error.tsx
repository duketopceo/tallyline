"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function RoadmapError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Roadmap" reset={reset} />;
}
