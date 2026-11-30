"use client";

import { SegmentError } from "@/components/app/segment-error";

export default function SettingsWorkspaceError({ error, reset }: { error: Error; reset: () => void }) {
  return <SegmentError label="Workspace settings" error={error} reset={reset} />;
}
