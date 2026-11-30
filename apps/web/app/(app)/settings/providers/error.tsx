"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ProvidersSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Sign-in providers" reset={reset} />;
}
