"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function AgentsSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Agents and keys" reset={reset} />;
}
