import { describe, expect, it } from "vitest";
import { fixture, replay, type ReplayRoute } from "../../test/github-replay.js";
import { createGithubReads, parsePullUrl, tagSeries } from "./github-reads.js";

// GitHub reads for Follow. Recorded JSON only; the injected fetch, token and
// clock mean no network and no wall-clock waits.

const REPO = "acme-labs/harbor-ledger";
const PULL = /\/pulls\/\d+$/;
const CHECKS = /\/check-runs/;

const pullRoute: ReplayRoute = { match: PULL, body: fixture("pull_head") };
const checks = (name: string, extra: Partial<ReplayRoute> = {}): ReplayRoute => ({ match: CHECKS, body: fixture(name), ...extra });

function setup(routes: ReplayRoute[]) {
  const http = replay(routes);
  let now = Date.parse("2026-01-05T10:00:00Z");
  const reads = createGithubReads({
    fetch: http.fetch,
    now: () => now,
    token: async (installationId) => `tok-${installationId}`,
  });
  return { http, reads, advance: (ms: number) => (now += ms), at: () => new Date(now).toISOString() };
}

const scope = { workspaceId: "ws-a" };
const repo = { fullName: REPO, installationId: 1001 };

describe("parsePullUrl", () => {
  it("accepts only https://github.com/{owner}/{repo}/pull/{n}", () => {
    expect(parsePullUrl(`https://github.com/${REPO}/pull/118`)).toEqual({ repo: REPO, number: 118 });
    for (const bad of [
      "javascript:alert(1)",
      "http://github.com/a/b/pull/1",
      "https://evil.example/a/b/pull/1",
      "https://github.com.evil.example/a/b/pull/1",
      "https://github.com/a/b/pull/1/files",
      "https://github.com/a/b/pull/1?x=1",
      "https://github.com/a/b/issues/1",
      "https://github.com/a/b/pull/0",
      null,
      42,
    ]) {
      expect(parsePullUrl(bad), String(bad)).toBeNull();
    }
  });
});

describe("tagSeries", () => {
  it("takes the prefix before the first digit", () => {
    expect(tagSeries("v0.9.2")).toBe("v");
    expect(tagSeries("ios-v0.4.0")).toBe("ios-v");
    expect(tagSeries("design-v1.0.0")).toBe("design-v");
    expect(tagSeries("1.0.0")).toBe("other");
  });
});

describe("CI reads", () => {
  it.each([
    ["check_runs_passing", "passing"],
    ["check_runs_pending", "pending"],
    ["check_runs_failing", "failing"],
    ["check_runs_none", "no-checks"],
  ])("maps %s to %s", async (name, state) => {
    const { reads } = setup([pullRoute, checks(name)]);
    const r = await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(r.state).toBe("ok");
    expect(r.items).toEqual([{ repo: REPO, number: 118, state, reason: null, asOf: null }]);
  });

  it("AE6: no bound repo is no-repo and makes no fetch", async () => {
    const { reads, http } = setup([]);
    expect(await reads.ci(scope, [], [{ repo: REPO, number: 1 }])).toEqual({ state: "no-repo", asOf: null, items: [], message: null });
    expect(await reads.versions(scope, [])).toEqual({ state: "no-repo", asOf: null, items: [], message: null });
    expect(http.calls).toHaveLength(0);
  });

  it("AE2: a 403 naming a missing permission is unavailable, and the second PR on the repo makes no fetch", async () => {
    const { reads, http } = setup([pullRoute, checks("forbidden_checks", { status: 403 })]);
    const r = await reads.ci(scope, [repo], [
      { repo: REPO, number: 118 },
      { repo: REPO, number: 119 },
    ]);
    expect(r.items.map((i) => [i.number, i.state, i.reason])).toEqual([
      [118, "unavailable", "permission"],
      [119, "unavailable", "permission"],
    ]);
    expect(http.count(PULL)).toBe(1);
    expect(http.count(CHECKS)).toBe(1);
  });

  it("caches the permission result for 10 minutes, then asks again", async () => {
    const { reads, http, advance } = setup([pullRoute, checks("forbidden_checks", { status: 403 })]);
    await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    advance(9 * 60_000);
    await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(http.calls).toHaveLength(2);
    advance(61_000);
    await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(http.calls).toHaveLength(4);
  });

  it("a 403 with x-ratelimit-remaining 0 is rate limited, not a permission failure", async () => {
    const { reads } = setup([
      pullRoute,
      checks("rate_limited", { status: 403, headers: { "x-ratelimit-remaining": "0" } }),
    ]);
    const r = await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(r.items[0]).toMatchObject({ state: "error", reason: null, asOf: null });
  });

  it("a 429 with a cached value returns it with its asOf; without one it is an error", async () => {
    const { reads, http, advance, at } = setup([pullRoute, checks("check_runs_pending")]);
    const cachedAt = at();
    await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    advance(61_000);
    http.set([{ match: /.*/, status: 429, headers: { "retry-after": "30" }, body: fixture("rate_limited") }]);
    const r = await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(r.items[0]).toEqual({ repo: REPO, number: 118, state: "pending", reason: null, asOf: cachedAt });
    expect(r.asOf).toBe(cachedAt);

    const cold = setup([{ match: /.*/, status: 429, body: fixture("rate_limited") }]);
    const none = await cold.reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(none.items[0]).toMatchObject({ state: "error", asOf: null });
  });

  it("remembers a rate limit across requests until the retry window passes", async () => {
    const { reads, http, advance } = setup([
      { match: /.*/, status: 429, headers: { "retry-after": "30" }, body: fixture("rate_limited") },
    ]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci(scope, [repo], one);
    await reads.ci(scope, [repo], one);
    await reads.versions(scope, [repo]);
    expect(http.calls).toHaveLength(1);
    advance(31_000);
    http.set([pullRoute, checks("check_runs_passing")]);
    expect((await reads.ci(scope, [repo], one)).items[0]!.state).toBe("passing");
    expect(http.calls).toHaveLength(3);
  });

  it("honours a retry-after given as an HTTP date", async () => {
    const { reads, http, advance } = setup([
      { match: /.*/, status: 429, headers: { "retry-after": new Date(Date.parse("2026-01-05T10:00:00Z") + 120_000).toUTCString() }, body: fixture("rate_limited") },
    ]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci(scope, [repo], one);
    advance(100_000);
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(1);
    advance(21_000);
    http.set([pullRoute, checks("check_runs_passing")]);
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(3);
  });

  it("reports the oldest cached time when items are served stale", async () => {
    const { reads, http, advance, at } = setup([pullRoute, checks("check_runs_pending")]);
    const first = at();
    await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    advance(30_000);
    await reads.ci(scope, [repo], [{ repo: REPO, number: 119 }]);
    advance(40_000);
    http.set([{ match: /.*/, status: 429, body: fixture("rate_limited") }]);
    const r = await reads.ci(scope, [repo], [
      { repo: REPO, number: 118 },
      { repo: REPO, number: 119 },
    ]);
    expect(r.asOf).toBe(first);
  });

  it("refuses a bound repo name with a dot segment before any fetch", async () => {
    const { reads, http } = setup([pullRoute, checks("check_runs_passing"), { match: /\/releases\?/, body: fixture("releases") }]);
    for (const fullName of ["../..", "./x", "x/..", "x/."]) {
      const bad = { fullName, installationId: 1001 };
      expect((await reads.ci(scope, [bad], [{ repo: fullName, number: 1 }])).items).toEqual([]);
      expect((await reads.versions(scope, [bad])).items).toEqual([]);
    }
    expect(http.calls).toHaveLength(0);
  });

  it("one rate-limited answer stops further reads for that installation in the request", async () => {
    const { reads, http } = setup([{ match: /.*/, status: 429, body: fixture("rate_limited") }]);
    await reads.ci(scope, [repo], [
      { repo: REPO, number: 1 },
      { repo: REPO, number: 2 },
      { repo: REPO, number: 3 },
    ]);
    expect(http.calls).toHaveLength(1);
  });

  it("caches a pending check for 60 s and refetches after the clock moves 61 s", async () => {
    const { reads, http, advance } = setup([pullRoute, checks("check_runs_pending")]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(2);
    advance(59_000);
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(2);
    advance(2_000);
    http.set([pullRoute, checks("check_runs_passing")]);
    const r = await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(4);
    expect(r.items[0]!.state).toBe("passing");
  });

  it("caches a terminal result for 10 minutes", async () => {
    const { reads, http, advance } = setup([pullRoute, checks("check_runs_passing")]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci(scope, [repo], one);
    advance(9 * 60_000);
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(2);
    advance(61_000);
    await reads.ci(scope, [repo], one);
    expect(http.calls).toHaveLength(4);
  });

  it("never shares a cache entry across workspaces or installations", async () => {
    const { reads, http } = setup([pullRoute, checks("check_runs_passing")]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci({ workspaceId: "ws-a" }, [{ fullName: REPO, installationId: 1001 }], one);
    await reads.ci({ workspaceId: "ws-b" }, [{ fullName: REPO, installationId: 2002 }], one);
    expect(http.count(CHECKS)).toBe(2);
    expect(http.calls.map((c) => c.auth)).toEqual(
      expect.arrayContaining(["Bearer tok-1001", "Bearer tok-2002"]),
    );
    // same installation id under another workspace is still its own entry
    await reads.ci({ workspaceId: "ws-c" }, [{ fullName: REPO, installationId: 1001 }], one);
    expect(http.count(CHECKS)).toBe(3);
  });

  it("a permission result in one workspace does not leak to another", async () => {
    const { reads, http } = setup([pullRoute, checks("forbidden_checks", { status: 403 })]);
    const one = [{ repo: REPO, number: 118 }];
    await reads.ci({ workspaceId: "ws-a" }, [{ fullName: REPO, installationId: 1001 }], one);
    http.set([pullRoute, checks("check_runs_passing")]);
    const r = await reads.ci({ workspaceId: "ws-b" }, [{ fullName: REPO, installationId: 2002 }], one);
    expect(r.items[0]!.state).toBe("passing");
  });

  it("a PR on a repo that is not bound triggers no fetch and is left out", async () => {
    const { reads, http } = setup([pullRoute, checks("check_runs_passing")]);
    const r = await reads.ci(scope, [repo], [{ repo: "someone-else/other-repo", number: 5 }]);
    expect(r.items).toEqual([]);
    expect(http.calls).toHaveLength(0);
  });

  it("a network failure is an item error, not a thrown error", async () => {
    const reads = createGithubReads({
      fetch: async () => {
        throw new Error("socket hang up");
      },
      now: () => 0,
      token: async () => "t",
    });
    const r = await reads.ci(scope, [repo], [{ repo: REPO, number: 118 }]);
    expect(r.items[0]!.state).toBe("error");
  });
});

describe("version reads", () => {
  it("groups by tag prefix with v* first, skips drafts and rebuilds links", async () => {
    const { reads } = setup([{ match: /\/releases\?/, body: fixture("releases") }]);
    const r = await reads.versions(scope, [repo]);
    expect(r.state).toBe("ok");
    expect(r.items.map((v) => `${v.series}:${v.tag}`)).toEqual([
      "v:v0.9.2",
      "v:v0.9.1",
      "design-v:design-v1.0.0",
      "ios-v:ios-v0.4.0",
    ]);
    for (const v of r.items) expect(v.url.startsWith("https://github.com/")).toBe(true);
    expect(r.items.find((v) => v.tag === "v0.9.1")!.url).toBe(`https://github.com/${REPO}/releases/tag/v0.9.1`);
  });

  it("keeps release notes as inert plain text", async () => {
    const { reads } = setup([{ match: /\/releases\?/, body: fixture("releases") }]);
    const notes = (await reads.versions(scope, [repo])).items.find((v) => v.tag === "v0.9.2")!.notes;
    expect(notes).not.toMatch(/[\u0000-\u0008\u000b-\u001f]/);
    expect(notes).not.toContain("\r");
  });

  it("falls back to tags when a repo has no releases", async () => {
    const { reads } = setup([
      { match: /\/releases\?/, body: fixture("releases_empty") },
      { match: /\/tags\?/, body: fixture("tags") },
    ]);
    const r = await reads.versions(scope, [repo]);
    expect(r.items.map((v) => v.tag)).toEqual(["v0.8.0", "v0.7.0"]);
    expect(r.items[0]!.publishedAt).toBeNull();
  });

  it("returns an empty list, not an error, when there are no releases and no tags", async () => {
    const { reads } = setup([
      { match: /\/releases\?/, body: fixture("releases_empty") },
      { match: /\/tags\?/, body: fixture("tags_empty") },
    ]);
    expect(await reads.versions(scope, [repo])).toEqual({ state: "ok", asOf: null, items: [], message: null });
  });

  it("caches for 10 minutes and serves the cached list with asOf under a rate limit", async () => {
    const { reads, http, advance, at } = setup([{ match: /\/releases\?/, body: fixture("releases") }]);
    const cachedAt = at();
    await reads.versions(scope, [repo]);
    advance(5 * 60_000);
    await reads.versions(scope, [repo]);
    expect(http.calls).toHaveLength(1);
    advance(6 * 60_000);
    http.set([{ match: /.*/, status: 429, body: fixture("rate_limited") }]);
    const r = await reads.versions(scope, [repo]);
    expect(r.state).toBe("ok");
    expect(r.asOf).toBe(cachedAt);
    expect(r.items.length).toBeGreaterThan(0);
  });

  it("is an error when the only repo fails and nothing is cached", async () => {
    const { reads } = setup([{ match: /.*/, status: 500, body: { message: "boom" } }]);
    const r = await reads.versions(scope, [repo]);
    expect(r.state).toBe("error");
    expect(r.items).toEqual([]);
  });
});
