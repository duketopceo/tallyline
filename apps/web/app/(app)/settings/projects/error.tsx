"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsProjectsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Project settings" error={error} reset={reset} />;
}
