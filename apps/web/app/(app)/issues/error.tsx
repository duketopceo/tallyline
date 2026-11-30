"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function IssuesError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Issues" reset={reset} />;
}
