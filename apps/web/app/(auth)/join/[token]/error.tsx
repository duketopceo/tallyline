"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function JoinError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="The invite" error={error} reset={reset} />;
}
