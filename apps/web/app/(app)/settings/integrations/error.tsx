"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsIntegrationsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Integrations" error={error} reset={reset} />;
}
