"use client";

import { AuthRouteError } from "@/components/auth-route-error";

export default function ConsentError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Authorization" error={error} reset={reset} />;
}
