import type { ReactNode } from "react";
import { AuthShell } from "@/components/account/auth-shell";

// the signed-out shell shared by sign-in-adjacent pages
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <AuthShell title={title} {...(description ? { description } : {})}>
      {children}
    </AuthShell>
  );
}
