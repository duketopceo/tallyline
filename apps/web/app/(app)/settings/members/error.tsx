"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsMembersError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Members" error={error} reset={reset} />;
}
