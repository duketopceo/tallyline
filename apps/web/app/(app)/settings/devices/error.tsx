"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsDevicesError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Devices" error={error} reset={reset} />;
}
