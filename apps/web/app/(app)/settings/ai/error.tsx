"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function AiSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="AI settings" reset={reset} />;
}
