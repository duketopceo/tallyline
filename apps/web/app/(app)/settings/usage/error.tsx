"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function UsageSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Usage" reset={reset} />;
}
