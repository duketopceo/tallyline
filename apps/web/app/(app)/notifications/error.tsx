"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function NotificationsError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Notifications" error={error} reset={reset} />;
}
