import { describe, expect, it } from "vitest";
import { run } from "./cli.js";
import type { CliIo } from "./commands.js";

interface Seen {
  method: string;
  path: string;
  query: string;
  body: Record<string, unknown> | undefined;
}

const PROJECT_ID = "33333333-3333-4333-8333-333333333333";

function repo(fullName: string, over: Record<string, unknown> = {}) {
  return {
    id: `id-${fullName}`,
    fullName,
    projectId: null,
    enabled: true,
    syncEnabled: false,
    syncStatus: "disabled",
    lastSyncedSha: null,
    syncedAt: null,
    stale: false,
    pendingShaPresent: false,
    warningCount: 0,
    ownerAllowed: fullName.startsWith("duketopceo/"),
    ...over,
  };
}

type Handler = (seen: Seen) => Response | undefined;

function harness(repos: ReturnType<typeof repo>[], handler: Handler = () => undefined) {
  const seen: Seen[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const fetch: CliIo["fetch"] = async (req) => {
    const u = new URL(req.url);
    const text = await req.text();
    const s: Seen = {
      method: req.method,
      path: u.pathname.replace("/v1/workspaces/acme", ""),
      query: u.search,
      body: text ? (JSON.parse(text) as Record<string, unknown>) : undefined,
    };
    seen.push(s);
    const custom = handler(s);
    if (custom) return custom;
    if (s.path === "/github/repos" && s.method === "GET") return Response.json({ repos });
    if (s.path === "/github/repos/sync") {
      const name = String(s.body?.fullName);
      const r = repos.find((x) => x.fullName === name);
      return Response.json({
        applied: s.body?.mode === "apply",
        fullName: name,
        ownerAllowed: r?.ownerAllowed ?? false,
        current: { syncEnabled: s.body?.mode === "apply", syncStatus: "never_synced" },
        next: { syncEnabled: s.body?.enabled, syncStatus: "never_synced", willSync: r?.ownerAllowed ?? false },
      });
    }
    if (s.path === "/github/repos/project") return Response.json(repo(String(s.body?.fullName), { projectId: s.body?.projectId }));
    if (s.path === "/github/repos/resync") return Response.json({ queued: true, coalesced: null });
    if (s.path === "/projects") return Response.json({ projects: [{ id: PROJECT_ID, name: "Kate" }] });
    if (s.path.endsWith("/status")) {
      return Response.json({
        repo: "duketopceo/kate",
        status: "ok",
        lastSyncedSha: "abcdef1234",
        syncedAt: null,
        errorCode: null,
        stale: false,
        projectId: null,
        plans: [{ path: "docs/plans/a.md", kind: "plan", scope: "KP", title: "A", warnings: ["w1"], units: { done: 1, total: 2 }, requirements: { done: 0, total: 0 } }],
      });
    }
    return Response.json({ error: { code: "NOT_FOUND", message: "x" } }, { status: 404 });
  };
  const io: CliIo = {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    env: { TALLYLINE_API_URL: "https://api.example.test", TALLYLINE_WORKSPACE: "acme", TALLYLINE_TOKEN: "tly_pat_x", TALLYLINE_KEYCHAIN: "off", HOME: "/nonexistent-home" },
    cwd: "/nonexistent-cwd",
    fetch,
    isTTY: false,
  };
  return { io, out, err, seen };
}

const writes = (seen: Seen[], mode: string) => seen.filter((s) => s.path === "/github/repos/sync" && s.body?.mode === mode);

describe("tallyline repos", () => {
  const fixture = () => [repo("duketopceo/kate"), repo("duketopceo/pace"), repo("Bartlett-Roofs/yam")];

  it("list --json returns the repos", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "list", "--json"], h.io)).toBe(0);
    expect(JSON.parse(h.out.join("")).repos).toHaveLength(3);
    expect(h.seen[0]).toMatchObject({ method: "GET", path: "/github/repos" });
  });

  it("status resolves the repo id and defaults to summary detail", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "status", "duketopceo/kate"], h.io)).toBe(0);
    const st = h.seen.find((s) => s.path.endsWith("/status"));
    expect(st?.path).toBe("/github/repos/id-duketopceo%2Fkate/status");
    expect(st?.query).toBe("?detail=summary");
    expect(h.out.join("\n")).toContain("units 1/2");
    expect(h.out.join("\n")).toContain("warning: w1");
  });

  it("status --items asks for item detail", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "status", "duketopceo/kate", "--items", "--json"], h.io)).toBe(0);
    expect(h.seen.find((s) => s.path.endsWith("/status"))?.query).toBe("?detail=items");
  });

  it("status of an unlinked repo exits 4", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "status", "duketopceo/nope"], h.io)).toBe(4);
  });

  it("enable is a dry run by default and --apply writes; --disable flips enabled", async () => {
    const dry = harness(fixture());
    expect(await run(["repos", "enable", "duketopceo/kate"], dry.io)).toBe(0);
    expect(dry.seen.at(-1)?.body).toEqual({ fullName: "duketopceo/kate", enabled: true, mode: "dry_run" });
    const on = harness(fixture());
    expect(await run(["repos", "enable", "duketopceo/kate", "--apply"], on.io)).toBe(0);
    expect(on.seen.at(-1)?.body).toEqual({ fullName: "duketopceo/kate", enabled: true, mode: "apply" });
    const off = harness(fixture());
    expect(await run(["repos", "enable", "duketopceo/kate", "--apply", "--disable"], off.io)).toBe(0);
    expect(off.seen.at(-1)?.body).toMatchObject({ enabled: false, mode: "apply" });
  });

  it("enable, link and resync send the stored fullName for a mixed-case argument", async () => {
    const e = harness(fixture());
    expect(await run(["repos", "enable", "Duketopceo/Kate", "--apply"], e.io)).toBe(0);
    expect(e.seen.at(-1)?.body).toMatchObject({ fullName: "duketopceo/kate" });
    const l = harness(fixture());
    expect(await run(["repos", "link", "Duketopceo/Kate", "--project", PROJECT_ID], l.io)).toBe(0);
    expect(l.seen.at(-1)?.body).toMatchObject({ fullName: "duketopceo/kate" });
    const r = harness(fixture());
    expect(await run(["repos", "resync", "Duketopceo/Kate"], r.io)).toBe(0);
    expect(r.seen.at(-1)?.body).toEqual({ fullName: "duketopceo/kate" });
  });

  it("enable surfaces OWNER_NOT_ALLOWED with exit 3", async () => {
    const h = harness(fixture(), (s) =>
      s.path === "/github/repos/sync"
        ? Response.json({ error: { code: "OWNER_NOT_ALLOWED", message: "owner not allowed" } }, { status: 403 })
        : undefined,
    );
    expect(await run(["repos", "enable", "Bartlett-Roofs/yam", "--apply"], h.io)).toBe(3);
    expect(h.err.join("\n")).toContain("OWNER_NOT_ALLOWED");
  });

  it("link resolves a project name and posts projectId", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "link", "duketopceo/kate", "--project", "kate", "--json"], h.io)).toBe(0);
    expect(h.seen.at(-1)?.body).toEqual({ fullName: "duketopceo/kate", projectId: PROJECT_ID });
    const byId = harness(fixture());
    expect(await run(["repos", "link", "duketopceo/kate", "--project", PROJECT_ID], byId.io)).toBe(0);
    expect(byId.seen.some((s) => s.path === "/projects")).toBe(false);
  });

  it("link without --project is a usage error", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "link", "duketopceo/kate"], h.io)).toBe(2);
  });

  it("resync posts the repo and reports queued", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "resync", "duketopceo/kate"], h.io)).toBe(0);
    expect(h.seen.at(-1)).toMatchObject({ path: "/github/repos/resync", body: { fullName: "duketopceo/kate" } });
    expect(h.out).toEqual(["queued"]);
  });

  it("rejects a malformed repo and an unknown subcommand", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "enable", "nope"], h.io)).toBe(2);
    expect(await run(["repos", "frobnicate"], h.io)).toBe(2);
  });
});

describe("tallyline repos onboard", () => {
  const fixture = () => [
    repo("duketopceo/kate"),
    repo("duketopceo/pace"),
    repo("duketopceo/already", { syncEnabled: true, syncStatus: "ok" }),
    repo("duketopceo/detached", { enabled: false }),
    repo("duketopceo/blocked", { ownerAllowed: false }),
    repo("Bartlett-Roofs/yam"),
    repo("someone/else"),
  ];

  it("never proposes Bartlett-Roofs repos and lists skipped ones", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "onboard", "--owner", "duketopceo", "--json"], h.io)).toBe(0);
    const j = JSON.parse(h.out.join("")) as { rows: { repo: string; action: string; reason: string }[]; note: string };
    const names = j.rows.map((r) => r.repo);
    expect(names).not.toContain("Bartlett-Roofs/yam");
    expect(names).not.toContain("someone/else");
    const by = Object.fromEntries(j.rows.map((r) => [r.repo, r]));
    expect(by["duketopceo/kate"]!.action).toBe("enable");
    expect(by["duketopceo/pace"]!.action).toBe("enable");
    expect(by["duketopceo/already"]!.action).toBe("none");
    expect(by["duketopceo/detached"]).toMatchObject({ action: "skip", reason: "not connected" });
    expect(by["duketopceo/blocked"]).toMatchObject({ action: "skip" });
    expect(j.note).toContain("does not report");
  });

  it("refuses --owner Bartlett-Roofs without any request", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "onboard", "--owner", "bartlett-roofs"], h.io)).toBe(2);
    expect(h.seen).toEqual([]);
  });

  it("requires --owner", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "onboard"], h.io)).toBe(2);
  });

  it("a dry run makes dry_run sync calls only, no applies", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "onboard", "--owner", "duketopceo"], h.io)).toBe(0);
    expect(writes(h.seen, "apply")).toHaveLength(0);
    expect(writes(h.seen, "dry_run").map((s) => s.body?.fullName).sort()).toEqual(["duketopceo/kate", "duketopceo/pace"]);
    expect(h.out.join("\n")).toContain("re-run with --apply");
  });

  it("--apply enables each candidate and prints the table", async () => {
    const h = harness(fixture());
    expect(await run(["repos", "onboard", "--owner", "duketopceo", "--apply"], h.io)).toBe(0);
    expect(writes(h.seen, "apply").map((s) => s.body?.fullName).sort()).toEqual(["duketopceo/kate", "duketopceo/pace"]);
    expect(h.out.join("\n")).toContain("enable -> enabled");
  });

  it("apply without an admin credential fails on the first write and attempts no more", async () => {
    const h = harness(fixture(), (s) =>
      s.path === "/github/repos/sync" && s.body?.mode === "apply"
        ? Response.json({ error: { code: "FORBIDDEN_ROLE", message: "admin required" } }, { status: 403 })
        : undefined,
    );
    expect(await run(["repos", "onboard", "--owner", "duketopceo", "--apply"], h.io)).toBe(3);
    expect(writes(h.seen, "apply")).toHaveLength(1);
    expect(h.err.join("\n")).toContain("FORBIDDEN_ROLE");
    expect(h.err.join("\n")).toContain("nothing was enabled");
  });

  it("a role failure after a success says earlier repos stay enabled", async () => {
    const h = harness(fixture(), (s) =>
      s.path === "/github/repos/sync" && s.body?.mode === "apply" && s.body.fullName === "duketopceo/pace"
        ? Response.json({ error: { code: "FORBIDDEN_ROLE", message: "admin required" } }, { status: 403 })
        : undefined,
    );
    expect(await run(["repos", "onboard", "--owner", "duketopceo", "--apply"], h.io)).toBe(3);
    const err = h.err.join("\n");
    expect(err).toContain("1 repo(s) enabled before the failure remain enabled");
    expect(err).not.toContain("nothing was enabled");
  });

  it("a non-role failure on one repo does not stop the rest and exits 1", async () => {
    const h = harness(fixture(), (s) =>
      s.path === "/github/repos/sync" && s.body?.mode === "apply" && s.body.fullName === "duketopceo/kate"
        ? Response.json({ error: { code: "OWNER_NOT_ALLOWED", message: "nope" } }, { status: 403 })
        : undefined,
    );
    expect(await run(["repos", "onboard", "--owner", "duketopceo", "--apply"], h.io)).toBe(1);
    expect(writes(h.seen, "apply")).toHaveLength(2);
    expect(h.out.join("\n")).toContain("enable -> failed");
  });
});
