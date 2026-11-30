"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function LabelsSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Labels" reset={reset} />;
}
