"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function WorkspacesError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Workspaces" error={error} reset={reset} />;
}
