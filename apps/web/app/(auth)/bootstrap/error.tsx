"use client";

import { AuthRouteError } from "@/components/auth-route-error";

export default function BootstrapError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Setup" error={error} reset={reset} />;
}
