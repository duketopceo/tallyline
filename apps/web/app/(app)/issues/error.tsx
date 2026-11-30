"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function IssuesError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Issues" error={error} reset={reset} />;
}
