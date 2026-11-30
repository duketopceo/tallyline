import { proxy } from "@/lib/proxy";

// Follow core read: plans, runs, pull requests, milestones and bound repos, from Tallyline's own
// database. The upstream path is built here from the validated route param, never from the client.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return proxy(req, `/projects/${encodeURIComponent((await params).id)}/follow`);
}
