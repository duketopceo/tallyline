"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function AgentConnectError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Connect a coding agent" reset={reset} />;
}
