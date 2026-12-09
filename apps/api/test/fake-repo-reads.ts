import { createHash } from "node:crypto";
import type { MergedPr, SyncReadFailure, SyncWarning } from "../src/services/github-reads.js";
import type { RepoSyncDeps } from "../src/services/repo-sync.js";

const PLAN_PATH_RE = /^(?:docs\/plans|plans)\/[^/]+\.md$/;

export const blobShaOf = (content: string) => createHash("sha1").update(content).digest("hex");

export interface FakeRepo {
  reads: RepoSyncDeps["reads"];
  files: Map<string, string>;
  prs: MergedPr[];
  prFiles: Map<number, string[]>;
  head: string;
  branch: string;
  failWith: SyncReadFailure | null;
  /** fail only the Nth blob read (1-based) */
  failBlobFrom: number | null;
  treeWarnings: SyncWarning[];
  /** committer date per commit sha; unlisted commits get a far-future date (no PR is cut off) */
  commitDates: Map<string, string>;
  calls: { blobs: string[]; prSince: string[]; prFiles: number[]; tree: number };
}

export function fakeRepo(initial: Record<string, string> = {}): FakeRepo {
  const f: FakeRepo = {
    files: new Map(Object.entries(initial)),
    prs: [],
    prFiles: new Map(),
    head: "a".repeat(40),
    branch: "main",
    failWith: null,
    failBlobFrom: null,
    treeWarnings: [],
    commitDates: new Map(),
    calls: { blobs: [], prSince: [], prFiles: [], tree: 0 },
    reads: undefined as unknown as RepoSyncDeps["reads"],
  };
  f.reads = {
    getDefaultBranchHead: async () => (f.failWith ? f.failWith : { ok: true, branch: f.branch, sha: f.head }),
    getPlanTree: async () => {
      if (f.failWith) return f.failWith;
      f.calls.tree++;
      const files = [...f.files.entries()]
        .filter(([p]) => p === "ROADMAP.md" || PLAN_PATH_RE.test(p))
        .map(([path, c]) => ({ path, blobSha: blobShaOf(c), size: Buffer.byteLength(c) }))
        .sort((a, b) => a.path.localeCompare(b.path));
      const complete = !f.treeWarnings.some((w) => w.code === "tree_truncated" || w.code === "too_many_plan_files");
      return { ok: true, files, warnings: f.treeWarnings, complete };
    },
    getBlob: async (_scope, _repo, blobSha) => {
      f.calls.blobs.push(blobSha);
      if (f.failWith) return f.failWith;
      if (f.failBlobFrom !== null && f.calls.blobs.length >= f.failBlobFrom) {
        return { ok: false, reason: "rate_limited", resetAt: "2026-12-09T00:00:00.000Z" };
      }
      for (const c of f.files.values()) {
        if (blobShaOf(c) === blobSha) return { ok: true, content: c, size: Buffer.byteLength(c), warnings: [] };
      }
      return { ok: false, reason: "not_found" };
    },
    listMergedPrsSince: async (_scope, _repo, since) => {
      f.calls.prSince.push(since);
      if (f.failWith) return f.failWith;
      return { ok: true, prs: f.prs.filter((p) => Date.parse(p.mergedAt) >= Date.parse(since)), warnings: [] };
    },
    getCommitDate: async (_scope, _repo, sha) => {
      if (f.failWith) return f.failWith;
      return { ok: true, date: f.commitDates.get(sha) ?? "2999-01-01T00:00:00.000Z" };
    },
    listPrFiles: async (_scope, _repo, number) => {
      f.calls.prFiles.push(number);
      if (f.failWith) return f.failWith;
      return { ok: true, files: f.prFiles.get(number) ?? [], complete: true };
    },
  };
  return f;
}

export function mergedPr(over: Partial<MergedPr> & { number: number }): MergedPr {
  return {
    title: `pr ${over.number}`,
    body: "",
    mergeCommitSha: `${String(over.number).padStart(2, "0")}${"c".repeat(38)}`,
    mergedAt: "2026-12-01T00:00:00.000Z",
    baseRef: "main",
    ...over,
  };
}
