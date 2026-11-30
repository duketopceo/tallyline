"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function IntegrationsSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Integrations" reset={reset} />;
}
