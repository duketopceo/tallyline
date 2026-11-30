"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function LinkError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Account linking" error={error} reset={reset} />;
}
