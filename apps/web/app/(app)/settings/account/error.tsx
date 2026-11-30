"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAccountError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Account settings" error={error} reset={reset} />;
}
