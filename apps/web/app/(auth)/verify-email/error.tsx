"use client";

import { AuthRouteError } from "@/components/auth-route-error";

export default function VerifyEmailError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Email confirmation" error={error} reset={reset} />;
}
