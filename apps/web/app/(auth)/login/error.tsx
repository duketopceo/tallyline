"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function LoginError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Sign-in" error={error} reset={reset} />;
}
