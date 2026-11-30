"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SupportError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Support" error={error} reset={reset} />;
}
