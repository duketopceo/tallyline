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

// Repo-sync readers (U3): default-branch head, plan tree, blob, merged PRs.

const SHA = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const BLOB = "3333333333333333333333333333333333333333";
const TOKEN = "tok-1001";

describe("getDefaultBranchHead", () => {
  it("reads the default branch name and head sha", async () => {
    const { reads, http } = setup([
      { match: /\/repos\/[^/]+\/[^/]+$/, body: fixture("repo_meta") },
      { match: /\/branches\/main$/, body: fixture("branch_main") },
    ]);
    expect(await reads.getDefaultBranchHead(scope, repo)).toEqual({ ok: true, branch: "main", sha: SHA });
    expect(http.calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
  });

  it("caches the head only for the short TTL", async () => {
    const { reads, http, advance } = setup([
      { match: /\/repos\/[^/]+\/[^/]+$/, body: fixture("repo_meta") },
      { match: /\/branches\/main$/, body: fixture("branch_main") },
    ]);
    await reads.getDefaultBranchHead(scope, repo);
    advance(30_000);
    await reads.getDefaultBranchHead(scope, repo);
    expect(http.calls).toHaveLength(2);
    advance(31_000);
    await reads.getDefaultBranchHead(scope, repo);
    expect(http.calls).toHaveLength(4);
  });

  it("rejects a malformed repo name before any request", async () => {
    const { reads, http } = setup([]);
    expect(await reads.getDefaultBranchHead(scope, { fullName: "../etc/passwd", installationId: 1 })).toEqual({
      ok: false,
      reason: "invalid_repo",
    });
    expect(http.calls).toHaveLength(0);
  });
});

describe("getPlanTree", () => {
  it("keeps docs/plans/*.md, plans/*.md and root ROADMAP.md and drops the rest", async () => {
    const { reads, http } = setup([{ match: /\/git\/trees\//, body: fixture("tree_plans") }]);
    const r = await reads.getPlanTree(scope, repo, SHA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.files.map((f) => f.path).sort()).toEqual(["ROADMAP.md", "docs/plans/a.md", "plans/b.md"]);
    expect(r.files.find((f) => f.path === "docs/plans/a.md")).toEqual({ path: "docs/plans/a.md", blobSha: BLOB, size: 1200 });
    expect(r.warnings).toEqual([]);
    expect(r.complete).toBe(true);
    expect(http.calls).toHaveLength(1);
    expect(http.calls[0]!.url).toContain(`/git/trees/${SHA}?recursive=1`);
  });

  it("caches by sha: the same sha is not read twice", async () => {
    const { reads, http, advance } = setup([{ match: /\/git\/trees\//, body: fixture("tree_plans") }]);
    await reads.getPlanTree(scope, repo, SHA);
    advance(24 * 3_600_000);
    await reads.getPlanTree(scope, repo, SHA);
    expect(http.calls).toHaveLength(1);
  });

  it("does not share a cached tree across workspaces", async () => {
    const { reads, http } = setup([{ match: /\/git\/trees\//, body: fixture("tree_plans") }]);
    await reads.getPlanTree(scope, repo, SHA);
    await reads.getPlanTree({ workspaceId: "ws-b" }, repo, SHA);
    expect(http.calls).toHaveLength(2);
  });

  it("caps plan files at 300 and warns; the roadmap is not counted", async () => {
    const tree = [
      { path: "ROADMAP.md", type: "blob", sha: "1".repeat(40), size: 10 },
      ...Array.from({ length: 305 }, (_, i) => ({
        path: `docs/plans/p${String(i).padStart(3, "0")}.md`,
        type: "blob",
        sha: String(i).padStart(40, "0"),
        size: 10,
      })),
    ];
    const { reads } = setup([{ match: /\/git\/trees\//, body: { sha: SHA, truncated: false, tree } }]);
    const r = await reads.getPlanTree(scope, repo, SHA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.files).toHaveLength(301);
    expect(r.files.some((f) => f.path === "ROADMAP.md")).toBe(true);
    expect(r.warnings.map((w) => w.code)).toEqual(["too_many_plan_files"]);
    expect(r.complete).toBe(false);
  });

  it("warns when GitHub truncated the tree", async () => {
    const { reads } = setup([{ match: /\/git\/trees\//, body: { sha: SHA, truncated: true, tree: [] } }]);
    const r = await reads.getPlanTree(scope, repo, SHA);
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual(["tree_truncated"]);
    expect(r.ok && r.complete).toBe(false);
  });

  it("rejects a sha that is not hex", async () => {
    const { reads, http } = setup([]);
    expect(await reads.getPlanTree(scope, repo, "main/../x")).toEqual({ ok: false, reason: "invalid_sha" });
    expect(http.calls).toHaveLength(0);
  });
});

describe("getBlob", () => {
  it("decodes base64 content and reports the size", async () => {
    const { reads } = setup([{ match: /\/git\/blobs\//, body: fixture("blob_plan") }]);
    expect(await reads.getBlob(scope, repo, BLOB, 16)).toEqual({
      ok: true,
      content: "# Plan\n\nU1. one\n",
      size: 16,
      warnings: [],
    });
  });

  it("refuses a blob over 1 MB before fetching it", async () => {
    const { reads, http } = setup([{ match: /\/git\/blobs\//, body: fixture("blob_plan") }]);
    const r = await reads.getBlob(scope, repo, BLOB, 1024 * 1024 + 1);
    expect(r).toMatchObject({ ok: true, content: null, size: 1024 * 1024 + 1 });
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual(["file_too_large"]);
    expect(http.calls).toHaveLength(0);
  });

  it("still refuses when the declared size lied and GitHub reports more than 1 MB", async () => {
    const { reads } = setup([
      { match: /\/git\/blobs\//, body: { sha: BLOB, encoding: "base64", size: 2_000_000, content: "AAAA" } },
    ]);
    const r = await reads.getBlob(scope, repo, BLOB, 10);
    expect(r).toMatchObject({ ok: true, content: null });
    expect(r.ok && r.warnings.map((w) => w.code)).toEqual(["file_too_large"]);
  });

  it("caches by blob sha", async () => {
    const { reads, http, advance } = setup([{ match: /\/git\/blobs\//, body: fixture("blob_plan") }]);
    await reads.getBlob(scope, repo, BLOB, 16);
    advance(24 * 3_600_000);
    await reads.getBlob(scope, repo, BLOB, 16);
    expect(http.calls).toHaveLength(1);
  });

  it("reports an unsupported encoding as an error, not content", async () => {
    const { reads } = setup([{ match: /\/git\/blobs\//, body: { sha: BLOB, encoding: "utf-8", size: 4, content: "abcd" } }]);
    expect(await reads.getBlob(scope, repo, BLOB, 4)).toEqual({ ok: false, reason: "error", status: 200 });
  });
});

describe("listMergedPrsSince", () => {
  const since = "2026-01-02T00:00:00Z";
  const routes = (): ReplayRoute[] => [
    { match: /\/pulls\?.*page=1(&|$)/, body: fixture("pulls_page1") },
    { match: /\/pulls\?.*page=2(&|$)/, body: fixture("pulls_page2") },
  ];

  it("pages until PRs are older than since and keeps only PRs merged into the default branch", async () => {
    const { reads, http } = setup(routes());
    const r = await reads.listMergedPrsSince(scope, repo, since, { defaultBranch: "main", perPage: 3 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.prs.map((p) => p.number)).toEqual([30, 27]);
    expect(r.prs[0]).toEqual({
      number: 30,
      title: "feat: U3 readers",
      body: "Implements U3 of docs/plans/x.md",
      mergeCommitSha: "c30c30c30c30c30c30c30c30c30c30c30c30c30c",
      mergedAt: "2026-01-04T10:00:00.000Z",
      baseRef: "main",
    });
    expect(r.warnings).toEqual([]);
    expect(http.calls).toHaveLength(2);
    expect(http.calls[0]!.url).toContain("state=closed&sort=updated&direction=desc");
  });

  it("excludes closed-unmerged PRs", async () => {
    const { reads } = setup(routes());
    const r = await reads.listMergedPrsSince(scope, repo, since, { defaultBranch: "main", perPage: 3 });
    expect(r.ok && r.prs.some((p) => p.number === 29)).toBe(false);
  });

  it("excludes PRs merged into a non-default branch", async () => {
    const { reads } = setup(routes());
    const r = await reads.listMergedPrsSince(scope, repo, since, { defaultBranch: "main", perPage: 3 });
    expect(r.ok && r.prs.some((p) => p.number === 28)).toBe(false);
  });

  it("stops after one short page without asking for the next", async () => {
    const { reads, http } = setup([{ match: /page=1(&|$)/, body: fixture("pulls_page2") }]);
    const r = await reads.listMergedPrsSince(scope, repo, since, { defaultBranch: "main" });
    expect(r.ok && r.prs.map((p) => p.number)).toEqual([27]);
    expect(http.calls).toHaveLength(1);
  });

  it("warns and stops at the PR cap", async () => {
    const page = Array.from({ length: 100 }, (_, i) => ({
      number: i + 1,
      title: "t",
      body: "",
      merged_at: "2026-01-04T10:00:00Z",
      updated_at: "2026-01-04T10:00:00Z",
      merge_commit_sha: "f".repeat(40),
      base: { ref: "main" },
    }));
    const { reads, http } = setup([{ match: /\/pulls\?/, body: page }]);
    const r = await reads.listMergedPrsSince(scope, repo, since, { defaultBranch: "main" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(http.calls).toHaveLength(10);
    expect(r.warnings.map((w) => w.code)).toEqual(["too_many_prs"]);
  });

  it("rejects an unparseable since date without a request", async () => {
    const { reads, http } = setup([]);
    expect(await reads.listMergedPrsSince(scope, repo, "yesterday", { defaultBranch: "main" })).toEqual({
      ok: false,
      reason: "invalid_since",
    });
    expect(http.calls).toHaveLength(0);
  });
});

describe("listPrFiles", () => {
  it("lists changed filenames across pages", async () => {
    const { reads, http } = setup([
      { match: /\/pulls\/30\/files\?.*page=1(&|$)/, body: fixture("pr_files_page1") },
      { match: /\/pulls\/30\/files\?.*page=2(&|$)/, body: fixture("pr_files_page2") },
    ]);
    const r = await reads.listPrFiles(scope, repo, 30, { perPage: 2 });
    expect(r).toEqual({ ok: true, files: ["docs/plans/x.md", "apps/api/src/a.ts", "README.md"], complete: true });
    expect(http.calls).toHaveLength(2);
  });

  it("reports complete: false when the page cap truncates the list", async () => {
    const { reads, http } = setup([{ match: /\/pulls\/9\/files/, body: [{ filename: "a.ts" }, { filename: "b.ts" }] }]);
    const r = await reads.listPrFiles(scope, repo, 9, { perPage: 2 });
    expect(r).toMatchObject({ ok: true, complete: false });
    expect(http.calls.length).toBeGreaterThan(1);
  });

  it("rejects a non-positive PR number", async () => {
    const { reads } = setup([]);
    expect(await reads.listPrFiles(scope, repo, 0)).toEqual({ ok: false, reason: "invalid_number" });
  });
});

describe("getCommitDate", () => {
  const SHA40 = "d".repeat(40);

  it("returns the committer date and caches it", async () => {
    const { reads, http } = setup([
      { match: /\/commits\//, body: { sha: SHA40, commit: { committer: { date: "2026-01-04T09:30:00Z" } } } },
    ]);
    expect(await reads.getCommitDate(scope, repo, SHA40)).toEqual({ ok: true, date: "2026-01-04T09:30:00.000Z" });
    await reads.getCommitDate(scope, repo, SHA40);
    expect(http.calls).toHaveLength(1);
  });

  it("rejects a malformed sha and a response without a date", async () => {
    const { reads } = setup([{ match: /\/commits\//, body: { commit: {} } }]);
    expect(await reads.getCommitDate(scope, repo, "zz")).toEqual({ ok: false, reason: "invalid_sha" });
    expect(await reads.getCommitDate(scope, repo, SHA40)).toMatchObject({ ok: false, reason: "error" });
  });
});

describe("error classification for the sync readers", () => {
  it("403 with rate-limit headers is rate_limited with the reset time", async () => {
    const reset = Math.floor(Date.parse("2026-01-05T10:05:00Z") / 1000);
    const { reads } = setup([
      {
        match: /\/git\/trees\//,
        status: 403,
        headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) },
        body: fixture("rate_limited"),
      },
    ]);
    expect(await reads.getPlanTree(scope, repo, SHA)).toEqual({
      ok: false,
      reason: "rate_limited",
      resetAt: "2026-01-05T10:05:00.000Z",
    });
  });

  it("429 with retry-after falls back to the retry window for the reset time", async () => {
    const { reads, http } = setup([
      { match: /\/git\/trees\//, status: 429, headers: { "retry-after": "120" }, body: fixture("rate_limited") },
    ]);
    expect(await reads.getPlanTree(scope, repo, SHA)).toEqual({
      ok: false,
      reason: "rate_limited",
      resetAt: "2026-01-05T10:02:00.000Z",
    });
    const again = await reads.listPrFiles(scope, repo, 5);
    expect(again).toMatchObject({ ok: false, reason: "rate_limited" });
    expect(http.calls).toHaveLength(1);
  });

  it("404 is not_found and nothing carries the token", async () => {
    const { reads } = setup([{ match: /.*/, status: 404, body: { message: `Not Found ${TOKEN}` } }]);
    const r = await reads.getPlanTree(scope, repo, SHA);
    expect(r).toEqual({ ok: false, reason: "not_found" });
    expect(JSON.stringify(r)).not.toContain(TOKEN);
  });

  it("a permission 403 is permission", async () => {
    const { reads } = setup([
      { match: /.*/, status: 403, body: { message: "Resource not accessible by integration" } },
    ]);
    expect(await reads.getBlob(scope, repo, BLOB, 10)).toEqual({ ok: false, reason: "permission" });
  });

  it("a thrown fetch error never leaks the token", async () => {
    const reads2 = createGithubReads({
      fetch: async (url, init) => {
        const auth = (init?.headers as Record<string, string>).authorization;
        throw new Error(`connect ECONNRESET ${url} with ${auth}`);
      },
      now: () => Date.parse("2026-01-05T10:00:00Z"),
      token: async () => TOKEN,
    });
    const results = [
      await reads2.getDefaultBranchHead(scope, repo),
      await reads2.getPlanTree(scope, repo, SHA),
      await reads2.getBlob(scope, repo, BLOB, 10),
      await reads2.listMergedPrsSince(scope, repo, "2026-01-01T00:00:00Z", { defaultBranch: "main" }),
      await reads2.listPrFiles(scope, repo, 1),
    ];
    for (const r of results) {
      expect(r).toEqual({ ok: false, reason: "unavailable" });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
    }
  });

  it("a failing token source never leaks through the result", async () => {
    const reads2 = createGithubReads({
      fetch: async () => new Response("{}"),
      now: () => 0,
      token: async () => {
        throw new Error(`mint failed for ${TOKEN}`);
      },
    });
    const r = await reads2.getPlanTree(scope, repo, SHA);
    expect(r).toEqual({ ok: false, reason: "unavailable" });
  });
});
