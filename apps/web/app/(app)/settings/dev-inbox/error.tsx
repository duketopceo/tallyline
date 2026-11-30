"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsDevInboxError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="The dev inbox" error={error} reset={reset} />;
}
