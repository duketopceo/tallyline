"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ProjectsIdUpdatesError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Project updates" error={error} reset={reset} />;
}
