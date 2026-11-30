"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function WorkspaceSettingsError({ reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Workspace settings" reset={reset} />;
}
