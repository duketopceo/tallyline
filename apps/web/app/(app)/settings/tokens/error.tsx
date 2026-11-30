"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsTokensError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Personal access tokens" error={error} reset={reset} />;
}
