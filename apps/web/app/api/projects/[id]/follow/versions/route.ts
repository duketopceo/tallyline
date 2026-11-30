import { proxy } from "@/lib/proxy";

// Releases and tags of the project's bound repos, read from GitHub by the API. It fails on its own.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return proxy(req, `/projects/${encodeURIComponent((await params).id)}/follow/versions`);
}
