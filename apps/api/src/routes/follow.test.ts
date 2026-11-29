import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { followCiSchema, followCoreSchema, followVersionsSchema } from "@tallyline/types";
import { app } from "../index.js";
import { fixture, replay } from "../../test/github-replay.js";
import { bindRepo, importPlan, issueOfUnit, mkSession, REPO, THREE } from "../../test/follow-seed.js";
import { mkProject, newSession, seedTenant, type Tenant } from "../../test/tenants.js";
import { clock } from "../services/clock.js";
import { setGithubReadsForTests } from "../services/follow.js";
import { createGithubReads } from "../services/github-reads.js";

// Follow endpoints over HTTP: who may call them, tenancy, and wire shape.

let A: Tenant;
let B: Tenant;
let member: string;
let outsider: string;
let projectA: { id: string };
let projectB: { id: string };

const ENDPOINTS = ["follow", "follow/ci", "follow/versions"] as const;
const path = (t: Tenant, projectId: string, suffix: string) => `/v1/workspaces/${t.ws.slug}/projects/${projectId}/${suffix}`;
const get = async (url: string, headers: Record<string, string> = {}) => {
  const res = await app.fetch(new Request(`http://api.test${url}`, { headers }));
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, json: json as { error?: { code: string } } & Record<string, unknown>, text };
};

beforeAll(async () => {
  A = await seedTenant("follow-r-a", "FRA");
  B = await seedTenant("follow-r-b", "FRB");
  member = `tly_session=${await newSession(A, "member")}`;
  outsider = `tly_session=${await newSession(B, "owner")}`;
  projectA = await mkProject(A);
  projectB = await mkProject(B);
  await importPlan(A, projectA.id, THREE);
  await importPlan(B, projectB.id, THREE);
  await mkSession(B, (await issueOfUnit(B, "U1")).id);
  await bindRepo(A, projectA.id);
  await mkSession(A, (await issueOfUnit(A, "U1")).id, { pullRequests: [`https://github.com/${REPO}/pull/118`] });
});

afterEach(() => setGithubReadsForTests(null));

describe.each(ENDPOINTS)("GET …/%s", (suffix) => {
  it("serves a workspace member", async () => {
    const http = replay([
      { match: /\/pulls\/\d+$/, body: fixture("pull_head") },
      { match: /\/check-runs/, body: fixture("check_runs_passing") },
      { match: /\/releases\?/, body: fixture("releases") },
    ]);
    setGithubReadsForTests(createGithubReads({ fetch: http.fetch, now: () => clock.ms(), token: async () => "t" }));
    const r = await get(path(A, projectA.id, suffix), { cookie: member });
    expect(r.status).toBe(200);
    const schema = suffix === "follow" ? followCoreSchema : suffix === "follow/ci" ? followCiSchema : followVersionsSchema;
    expect(schema.safeParse(r.json).success, r.text).toBe(true);
  });

  it("serves a PAT minted by a member, read scope included", async () => {
    setGithubReadsForTests(createGithubReads({ fetch: replay([]).fetch, now: () => clock.ms(), token: async () => "t" }));
    const r = await get(path(A, projectA.id, suffix), { authorization: `Bearer ${A.pats.read}` });
    expect(r.status).toBe(200);
  });

  it("is 401 without credentials", async () => {
    expect((await get(path(A, projectA.id, suffix))).status).toBe(401);
  });

  it("is 403 FORBIDDEN_AGENT for an agent key, read or write", async () => {
    for (const key of [A.agentKeys.read, A.agentKeys.write]) {
      const r = await get(path(A, projectA.id, suffix), { authorization: `Bearer ${key}` });
      expect(r.status).toBe(403);
      expect(r.json.error?.code).toBe("FORBIDDEN_AGENT");
    }
  });

  it("is 403 for a member of another workspace", async () => {
    const r = await get(path(A, projectA.id, suffix), { cookie: outsider });
    expect(r.status).toBe(403);
  });

  it("is 404 for a project id from another workspace, and leaks nothing of it", async () => {
    const r = await get(path(A, projectB.id, suffix), { cookie: member });
    expect(r.status).toBe(404);
    expect(r.text).not.toContain(B.sentinel);
  });

  it("is 404 for a missing or malformed project id", async () => {
    expect((await get(path(A, "00000000-0000-4000-8000-000000000000", suffix), { cookie: member })).status).toBe(404);
    expect((await get(path(A, "not-a-uuid", suffix), { cookie: member })).status).toBe(404);
  });
});

describe("GET …/follow shape", () => {
  it("returns only this project's plans and runs", async () => {
    const r = await get(path(A, projectA.id, "follow"), { cookie: member });
    const core = followCoreSchema.parse(r.json);
    expect(core.project.id).toBe(projectA.id);
    expect(core.plans).toHaveLength(1);
    expect(core.runs).toHaveLength(1);
    expect(r.text).not.toContain(B.sentinel);
  });
});
