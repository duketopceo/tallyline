"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAgentsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Agents and keys" error={error} reset={reset} />;
}
