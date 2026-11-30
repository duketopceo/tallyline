"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function ResetPasswordError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Password reset" error={error} reset={reset} />;
}
