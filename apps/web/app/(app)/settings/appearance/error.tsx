"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function AppearanceSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Appearance" reset={reset} />;
}
