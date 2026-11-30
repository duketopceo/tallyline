"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAppearanceError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Appearance" error={error} reset={reset} />;
}
