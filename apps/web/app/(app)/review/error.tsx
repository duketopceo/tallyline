"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function ReviewError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="The review queue" error={error} reset={reset} />;
}
