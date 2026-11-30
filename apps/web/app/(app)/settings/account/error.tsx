"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function AccountSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Account settings" reset={reset} />;
}
