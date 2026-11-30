"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function InvitesSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Invites" reset={reset} />;
}
