"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsAgentsConnectError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Connect a coding agent" error={error} reset={reset} />;
}
