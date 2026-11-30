"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function MyIssuesError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="My issues" reset={reset} />;
}
