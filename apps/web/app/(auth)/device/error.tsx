"use client";

import { AuthRouteError } from "@/components/auth-route-states";

export default function DeviceError({ error, reset }: { error: Error; reset: () => void }) {
  return <AuthRouteError label="Device pairing" error={error} reset={reset} />;
}
