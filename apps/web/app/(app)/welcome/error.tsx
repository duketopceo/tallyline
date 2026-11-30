"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function WelcomeError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Welcome" error={error} reset={reset} />;
}
