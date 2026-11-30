"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsLabelsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Labels" error={error} reset={reset} />;
}
