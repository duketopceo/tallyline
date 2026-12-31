import { redirect } from "next/navigation";
import { api, type Me } from "@/lib/api";
import { WorkspaceChooser } from "@/components/workspace-chooser";
import { AuthCard } from "@/components/account/auth-card";
import { DEFAULT_LANDING } from "@/lib/landing";

// session-gated workspace picker — lives under (auth), not (app): the app
// shell renders Sidebar/CommandPalette bound to a workspaceSlug, which is
// exactly what's being resolved here
export default async function WorkspacesPage() {
  const me = await api<Me>("/v1/auth/me");
  if (!me.data) redirect("/login?error=no_workspace");
  const memberships = me.data.memberships ?? [];
  if (memberships.length === 0) {
    redirect("/login?error=no_workspace");
  }
  if (memberships.length === 1) {
    // nothing to choose — rebind + land; the API session may still point at
    // the only workspace anyway
    redirect(DEFAULT_LANDING);
  }
  return (
    <AuthCard title="Choose a workspace" description="Pick where this session should land.">
      <WorkspaceChooser memberships={memberships} />
    </AuthCard>
  );
}
