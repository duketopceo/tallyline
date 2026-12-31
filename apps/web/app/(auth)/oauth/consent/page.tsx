import { api } from "@/lib/api";
import { AuthShell } from "@/components/account/auth-shell";
import { ConsentForm, type ConsentView } from "./consent-form";

// MCP connector consent (PLAN-011). The API validated the client, redirect
// URI, PKCE and resource at /oauth/authorize; this page only shows the
// request and posts the decision. Middleware sends signed-out users through
// /login and back here.
export default async function ConsentPage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const { request } = await searchParams;
  const view = request
    ? await api<ConsentView>(`/v1/oauth/consent/${encodeURIComponent(request)}`)
    : null;
  const data = view?.data;
  const title = !data
    ? "This request is no longer valid"
    : data.workspaces.length === 0
      ? "No workspace to connect"
      : `Connect ${data.client.name}`;
  const description = !data
    ? "The authorization request expired or was already used. Go back to the app that sent you here and connect again."
    : data.workspaces.length === 0
      ? "Your account is not a member of any workspace."
      : "It acts in the workspace you choose, as an agent connected by you.";
  return (
    <AuthShell wide title={title} description={description}>
      {data ? <ConsentForm view={data} /> : null}
    </AuthShell>
  );
}
