"use client";

import type { ReactNode } from "react";
import "@/components/auth-route-error";

// Renders its children untouched. Importing the error body here puts it in the chunk group every
// (auth) route already loads, so each route's error.tsx reuses one copy instead of bundling its own
// (the bundle budget counts a duplicate per route).
export function AuthBoundaryScope({ children }: { children: ReactNode }) {
  return children;
}
