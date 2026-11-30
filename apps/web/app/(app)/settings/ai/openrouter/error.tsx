"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function OpenRouterError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Connect OpenRouter" reset={reset} />;
}
