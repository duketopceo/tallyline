"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function TriageError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Triage" error={error} reset={reset} />;
}
