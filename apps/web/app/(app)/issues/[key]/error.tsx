"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function IssuesKeyError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="This issue" error={error} reset={reset} />;
}
