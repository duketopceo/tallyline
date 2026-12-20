import { NextResponse } from "next/server";
import { proxy } from "@/lib/proxy";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    fullName?: string;
    action?: string;
    teamKey?: string;
    projectId?: string | null;
    enabled?: boolean;
  } | null;
  const action = body?.action ?? "connect";
  if (
    !body?.fullName ||
    (action !== "connect" &&
      action !== "disconnect" &&
      action !== "project" &&
      action !== "sync" &&
      action !== "resync")
  ) {
    return NextResponse.json(
      {
        error: {
          code: "BAD_REQUEST",
          message: "expected {fullName, action: 'connect'|'disconnect'|'project'|'sync'|'resync'}",
        },
      },
      { status: 400 },
    );
  }
  // rebuild the upstream body — the client's `action` discriminator is not
  // part of the API schema
  const payload =
    action === "connect"
      ? { fullName: body.fullName, teamKey: body.teamKey }
      : action === "project"
        ? { fullName: body.fullName, projectId: body.projectId ?? null }
        : action === "sync"
          ? { fullName: body.fullName, enabled: body.enabled ?? true, mode: "apply" }
          : { fullName: body.fullName };
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  const upstream = new Request(req.url, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  return proxy(upstream, `/github/repos/${action}`);
}
