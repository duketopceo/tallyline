"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function MyIssuesError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="My issues" error={error} reset={reset} />;
}
