"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Settings" error={error} reset={reset} />;
}
