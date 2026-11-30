"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ProjectUpdatesError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Project updates" reset={reset} />;
}
