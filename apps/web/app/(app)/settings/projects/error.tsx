"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ProjectsSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Project settings" reset={reset} />;
}
