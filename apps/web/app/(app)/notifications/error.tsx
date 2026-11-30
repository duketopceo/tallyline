"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function NotificationsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Notifications" reset={reset} />;
}
