import type { ReactNode } from "react";
import { AuthBoundaryScope } from "@/components/auth-boundary-scope";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthBoundaryScope>{children}</AuthBoundaryScope>;
}
