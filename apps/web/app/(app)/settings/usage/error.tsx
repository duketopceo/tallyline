"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsUsageError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Usage" error={error} reset={reset} />;
}
