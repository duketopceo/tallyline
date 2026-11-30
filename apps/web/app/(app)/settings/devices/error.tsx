"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function DevicesSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Devices" reset={reset} />;
}
