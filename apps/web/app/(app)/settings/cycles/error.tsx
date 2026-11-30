"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsCyclesError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Cycles" error={error} reset={reset} />;
}
