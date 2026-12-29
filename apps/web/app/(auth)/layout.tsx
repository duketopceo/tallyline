import type { ReactNode } from "react";
import { AuthBoundaryScope } from "@/components/auth-boundary-scope";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthBoundaryScope>
      <div className="min-h-screen bg-canvas text-ink">{children}</div>
    </AuthBoundaryScope>
  );
}
