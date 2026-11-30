"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function TokensSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Personal access tokens" reset={reset} />;
}
