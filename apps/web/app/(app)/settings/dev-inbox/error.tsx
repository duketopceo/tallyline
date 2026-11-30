"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function DevInboxError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="The dev inbox" reset={reset} />;
}
