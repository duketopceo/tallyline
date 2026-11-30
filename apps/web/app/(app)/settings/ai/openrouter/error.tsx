"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAiOpenrouterError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Connect OpenRouter" error={error} reset={reset} />;
}
