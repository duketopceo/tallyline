"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAiError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="AI settings" error={error} reset={reset} />;
}
