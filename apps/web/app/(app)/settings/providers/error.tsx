"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsProvidersError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Sign-in providers" error={error} reset={reset} />;
}
