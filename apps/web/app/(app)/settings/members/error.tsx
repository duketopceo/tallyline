"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function MembersSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Members" reset={reset} />;
}
