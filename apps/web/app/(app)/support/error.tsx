"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SupportError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Support" reset={reset} />;
}
