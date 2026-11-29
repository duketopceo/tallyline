// Follow screen reads (Design v1, KTD6). Members only: these views span every
// agent's runs, so an agent key is refused outright (the session routes limit
// agent keys to their own sessions).
import { Hono, type Context } from "hono";
import { HttpError } from "../lib/errors.js";
import { followCi, followCore, followVersions } from "../services/follow.js";
import { requireWorkspace } from "./workspaces.js";

async function memberScope(c: Context) {
  const ws = await requireWorkspace(c);
  if (c.get("agentAuth")) {
    throw new HttpError(403, "FORBIDDEN_AGENT", "the Follow views are for workspace members; agent keys cannot read them");
  }
  return ws;
}

export const followRoutes = new Hono()
  .get("/workspaces/:ws/projects/:id/follow", async (c) => {
    const ws = await memberScope(c);
    return c.json(await followCore(ws.id, c.req.param("id")));
  })
  .get("/workspaces/:ws/projects/:id/follow/ci", async (c) => {
    const ws = await memberScope(c);
    return c.json(await followCi(ws.id, c.req.param("id")));
  })
  .get("/workspaces/:ws/projects/:id/follow/versions", async (c) => {
    const ws = await memberScope(c);
    return c.json(await followVersions(ws.id, c.req.param("id")));
  });
