import { proxy } from "@/lib/proxy";

// CI per pull request, read from GitHub by the API (cached, permission-aware). It fails on its own.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return proxy(req, `/projects/${encodeURIComponent((await params).id)}/follow/ci`);
}
