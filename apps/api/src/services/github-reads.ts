// GitHub reads for the Follow screen (Design v1, KTD8): CI per pull request and
// the version list, on demand, cached, permission-aware.
//
// - Inputs come from the server only. Repos arrive as the project's bound repos
//   (a repo full name plus its installation id) and pull requests as parsed
//   numbers; nothing from a request reaches a GitHub URL.
// - The fetch, the token source and the clock are injected, so tests replay
//   recorded JSON and move time without a network.
// - Every cache key carries the workspace and the installation, so two tenants
//   never share an entry, even for the same repo full name.
import type { FollowCi, FollowCiItem, FollowVersion, FollowVersions } from "@tallyline/types";

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export interface GithubReadDeps {
  fetch: Fetcher;
  /** epoch milliseconds */
  now: () => number;
  /** installation access token */
  token: (installationId: number) => Promise<string>;
}

export interface BoundRepo {
  fullName: string;
  installationId: number;
}

export interface PullRef {
  repo: string;
  number: number;
}

export interface ReadScope {
  workspaceId: string;
}

export type SyncReadFailure =
  | { ok: false; reason: "rate_limited"; resetAt: string }
  | { ok: false; reason: "error"; status: number }
  | {
      ok: false;
      reason: "not_found" | "permission" | "unavailable" | "invalid_repo" | "invalid_sha" | "invalid_since" | "invalid_number" | "invalid_size";
    };

export type SyncRead<T> = ({ ok: true } & T) | SyncReadFailure;

const MALFORMED: SyncReadFailure = { ok: false, reason: "error", status: 200 };
const clampPerPage = (n?: number): number => Math.min(Math.max(Math.trunc(n ?? 100), 1), 100);

export interface SyncWarning {
  code: "file_too_large" | "too_many_plan_files" | "too_many_prs" | "tree_truncated";
  /** human-readable; never contains a token */
  detail: string;
  blobSha?: string;
}

export interface DefaultBranchHead {
  branch: string;
  sha: string;
}

export interface PlanTreeFile {
  path: string;
  blobSha: string;
  size: number;
}

export interface PlanTree {
  files: PlanTreeFile[];
  warnings: SyncWarning[];
  /** false when the tree was truncated or capped, so absent paths are not proof of deletion */
  complete: boolean;
}

export interface BlobRead {
  /** null when the blob was refused; see warnings */
  content: string | null;
  size: number;
  warnings: SyncWarning[];
}

export interface MergedPr {
  number: number;
  title: string;
  body: string;
  mergeCommitSha: string | null;
  mergedAt: string;
  baseRef: string;
}

export interface MergedPrs {
  prs: MergedPr[];
  warnings: SyncWarning[];
}

const SHA_RE = /^[0-9a-f]{7,64}$/i;
const PLAN_PATH_RE = /^(?:docs\/plans|plans)\/[^/]+\.md$/;
export const ROADMAP_PATH = "ROADMAP.md";
const MAX_BLOB_BYTES = 1024 * 1024;
const BLOB_CACHE_MAX_BYTES = 256 * 1024;
const MAX_PLAN_FILES = 300;
const MAX_SYNC_PRS = 1000;
const MAX_PR_FILE_PAGES = 30;
const IMMUTABLE_TTL_MS = 7 * 24 * 60 * 60_000;

const GH_API = "https://api.github.com";
const PENDING_TTL_MS = 60_000;
const TERMINAL_TTL_MS = 10 * 60_000;
const PERMISSION_TTL_MS = 10 * 60_000;
const RATE_LIMIT_DEFAULT_MS = 60_000;
const RATE_LIMIT_MAX_MS = 15 * 60_000;
const VERSIONS_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 2000;
const MAX_PULLS = 40;
const PULL_CONCURRENCY = 5;
const MAX_VERSIONS_PER_REPO = 30;
const NOTES_MAX = 1000;
const REPO_RE = /^(?!\.{1,2}\/)[A-Za-z0-9_.-]+\/(?!\.{1,2}$)[A-Za-z0-9_.-]+$/;
const PULL_URL_RE = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d{1,9})$/;

/**
 * A pull request URL as `{repo, number}`, or null for anything that is not
 * exactly `https://github.com/{owner}/{repo}/pull/{n}` (other hosts, other
 * schemes such as javascript:, extra path or query).
 */
export function parsePullUrl(url: unknown): PullRef | null {
  if (typeof url !== "string") return null;
  const m = PULL_URL_RE.exec(url.trim());
  if (!m) return null;
  const number = Number(m[3]);
  if (!Number.isSafeInteger(number) || number < 1) return null;
  return { repo: `${m[1]}/${m[2]}`, number };
}

export const pullUrl = (repo: string, number: number) => `https://github.com/${repo}/pull/${number}`;

interface CacheEntry<T> {
  value: T;
  at: number;
  ttl: number;
}

type CiValue = Pick<FollowCiItem, "state" | "reason">;

type Outcome = { kind: "ok" } | { kind: "permission" } | { kind: "rate-limited"; retryMs: number } | { kind: "error"; status: number };

/** how long to leave an installation alone after a rate-limited answer */
function retryAfterMs(res: Response, now: number): number {
  const header = res.headers.get("retry-after");
  const seconds = Number(header);
  if (header !== null && Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, RATE_LIMIT_MAX_MS);
  // the header may also be an HTTP date
  const at = header ? Date.parse(header) : Number.NaN;
  if (!Number.isNaN(at) && at > now) return Math.min(at - now, RATE_LIMIT_MAX_MS);
  return RATE_LIMIT_DEFAULT_MS;
}

function classify(res: Response, message: string, now: number): Outcome {
  if (res.ok) return { kind: "ok" };
  const limited =
    res.status === 429 ||
    (res.status === 403 &&
      (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.get("retry-after") !== null));
  if (limited) return { kind: "rate-limited", retryMs: retryAfterMs(res, now) };
  if (
    res.status === 403 &&
    (res.headers.get("x-accepted-github-permissions") !== null || /not accessible by integration|permission/i.test(message))
  ) {
    return { kind: "permission" };
  }
  return { kind: "error", status: res.status };
}

async function bodyOf(res: Response): Promise<{ json: unknown; message: string }> {
  const text = await res.text().catch(() => "");
  try {
    const json: unknown = JSON.parse(text);
    const message = json && typeof json === "object" ? String((json as { message?: unknown }).message ?? "") : "";
    return { json, message };
  } catch {
    return { json: null, message: text.slice(0, 200) };
  }
}

const FAILING_CONCLUSIONS = new Set(["failure", "timed_out", "cancelled", "action_required", "startup_failure", "stale"]);

function ciState(json: unknown): CiValue["state"] {
  const runs = (json as { check_runs?: { status?: string; conclusion?: string | null }[] } | null)?.check_runs;
  if (!Array.isArray(runs) || runs.length === 0) return "no-checks";
  if (runs.some((r) => r.status === "completed" && r.conclusion && FAILING_CONCLUSIONS.has(r.conclusion))) return "failing";
  if (runs.some((r) => r.status !== "completed")) return "pending";
  return "passing";
}

/** the prefix before the first digit: `v`, `ios-v`, `design-v`; `other` when there is none */
export function tagSeries(tag: string): string {
  const m = /^([^\d]+)\d/.exec(tag);
  return m ? m[1]! : "other";
}

function plainText(input: unknown): string {
  if (typeof input !== "string") return "";
  return input.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim().slice(0, NOTES_MAX);
}

function isoOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function createGithubReads(deps: GithubReadDeps) {
  const cache = new Map<string, CacheEntry<unknown>>();

  const key = (scope: ReadScope, installationId: number, ...parts: (string | number)[]) =>
    [scope.workspaceId, installationId, ...parts].join("|");

  function remember<T>(k: string, value: T, ttl: number): void {
    cache.delete(k);
    cache.set(k, { value, at: deps.now(), ttl });
    while (cache.size > CACHE_MAX_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  function recall<T>(k: string): { value: T; at: number; fresh: boolean } | null {
    const e = cache.get(k) as CacheEntry<T> | undefined;
    if (!e) return null;
    return { value: e.value, at: e.at, fresh: deps.now() - e.at < e.ttl };
  }

  async function get(installationId: number, path: string): Promise<Response> {
    const token = await deps.token(installationId);
    return deps.fetch(`${GH_API}${path}`, {
      method: "GET",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
      },
      signal: AbortSignal.timeout(8000),
    });
  }

  const limitKey = (scope: ReadScope, installationId: number) => key(scope, installationId, "rate-limit");

  function noteLimited(scope: ReadScope, installationId: number, limited: Set<number>, retryMs: number): void {
    limited.add(installationId);
    remember(limitKey(scope, installationId), true, retryMs);
  }

  const iso = (ms: number) => new Date(ms).toISOString();

  async function ciForPull(
    scope: ReadScope,
    repo: BoundRepo,
    number: number,
    limited: Set<number>,
  ): Promise<FollowCiItem> {
    const base = { repo: repo.fullName, number };
    const inst = repo.installationId;
    const cacheKey = key(scope, inst, repo.fullName, "ci", number);
    const permKey = key(scope, inst, repo.fullName, "permission");

    const perm = recall<true>(permKey);
    if (perm?.fresh) return { ...base, state: "unavailable", reason: "permission", asOf: null };
    const hit = recall<CiValue>(cacheKey);
    if (hit?.fresh) return { ...base, ...hit.value, asOf: null };

    const fromStale = (): FollowCiItem =>
      hit ? { ...base, ...hit.value, asOf: iso(hit.at) } : { ...base, state: "error", reason: null, asOf: null };

    // one rate-limited answer ends GitHub reads for this installation, here and in the
    // requests that follow until the retry window passes
    if (limited.has(inst) || recall<true>(limitKey(scope, inst))?.fresh) return fromStale();

    try {
      const pr = await get(inst, `/repos/${repo.fullName}/pulls/${number}`);
      const prBody = await bodyOf(pr);
      const prOutcome = classify(pr, prBody.message, deps.now());
      if (prOutcome.kind === "rate-limited") {
        noteLimited(scope, inst, limited, prOutcome.retryMs);
        return fromStale();
      }
      if (prOutcome.kind === "permission") {
        remember(permKey, true, PERMISSION_TTL_MS);
        return { ...base, state: "unavailable", reason: "permission", asOf: null };
      }
      const sha = (prBody.json as { head?: { sha?: unknown } } | null)?.head?.sha;
      if (prOutcome.kind !== "ok" || typeof sha !== "string" || !/^[0-9a-f]{7,64}$/i.test(sha)) {
        return { ...base, state: "error", reason: null, asOf: null };
      }

      const checks = await get(inst, `/repos/${repo.fullName}/commits/${sha}/check-runs?per_page=100`);
      const checksBody = await bodyOf(checks);
      const outcome = classify(checks, checksBody.message, deps.now());
      if (outcome.kind === "rate-limited") {
        noteLimited(scope, inst, limited, outcome.retryMs);
        return fromStale();
      }
      if (outcome.kind === "permission") {
        remember(permKey, true, PERMISSION_TTL_MS);
        return { ...base, state: "unavailable", reason: "permission", asOf: null };
      }
      if (outcome.kind !== "ok") return { ...base, state: "error", reason: null, asOf: null };

      const state = ciState(checksBody.json);
      remember<CiValue>(cacheKey, { state, reason: null }, state === "pending" ? PENDING_TTL_MS : TERMINAL_TTL_MS);
      return { ...base, state, reason: null, asOf: null };
    } catch {
      return { ...base, state: "error", reason: null, asOf: null };
    }
  }

  /**
   * CI per pull request. Only pull requests of bound repos are read; others
   * are left out of `items`. The first pull request of a repo is read alone, so a
   * permission or rate-limit answer on it spares the rest.
   */
  async function ci(scope: ReadScope, repos: BoundRepo[], pulls: PullRef[]): Promise<FollowCi> {
    if (repos.length === 0) return { state: "no-repo", asOf: null, items: [], message: null };
    const byName = new Map(repos.filter((r) => REPO_RE.test(r.fullName)).map((r) => [r.fullName.toLowerCase(), r]));
    const wanted = new Map<string, { repo: BoundRepo; numbers: number[] }>();
    const seen = new Set<string>();
    let taken = 0;
    for (const p of pulls) {
      const repo = byName.get(p.repo.toLowerCase());
      const id = `${p.repo.toLowerCase()}#${p.number}`;
      if (!repo || seen.has(id) || taken >= MAX_PULLS) continue;
      seen.add(id);
      taken++;
      const g = wanted.get(repo.fullName) ?? { repo, numbers: [] };
      g.numbers.push(p.number);
      wanted.set(repo.fullName, g);
    }
    const limited = new Set<number>();
    const groups = await Promise.all(
      [...wanted.values()].map(async ({ repo, numbers }) => {
        // the first pull request of a repo goes alone: a permission or rate-limit
        // answer is cached by then and spares the rest
        const [head, ...rest] = numbers;
        const out: FollowCiItem[] = [await ciForPull(scope, repo, head!, limited)];
        for (let i = 0; i < rest.length; i += PULL_CONCURRENCY) {
          const chunk = rest.slice(i, i + PULL_CONCURRENCY);
          out.push(...(await Promise.all(chunk.map((n) => ciForPull(scope, repo, n, limited)))));
        }
        return out;
      }),
    );
    const items = groups.flat();
    const stale = items.map((i) => i.asOf).filter((a): a is string => a !== null).sort();
    return { state: "ok", asOf: stale[0] ?? null, items, message: null };
  }

  async function versionsForRepo(
    scope: ReadScope,
    repo: BoundRepo,
  ): Promise<{ items: FollowVersion[]; asOf: string | null; error: string | null }> {
    const cacheKey = key(scope, repo.installationId, repo.fullName, "versions");
    const hit = recall<FollowVersion[]>(cacheKey);
    if (hit?.fresh) return { items: hit.value, asOf: null, error: null };
    if (recall<true>(limitKey(scope, repo.installationId))?.fresh) {
      return hit ? { items: hit.value, asOf: iso(hit.at), error: null } : { items: [], asOf: null, error: "GitHub rate limit reached" };
    }
    const fallback = (error: string) =>
      hit ? { items: hit.value, asOf: iso(hit.at), error: null } : { items: [], asOf: null, error };

    try {
      const rel = await get(repo.installationId, `/repos/${repo.fullName}/releases?per_page=${MAX_VERSIONS_PER_REPO}`);
      const relBody = await bodyOf(rel);
      const relOutcome = classify(rel, relBody.message, deps.now());
      if (relOutcome.kind === "rate-limited") {
        remember(limitKey(scope, repo.installationId), true, relOutcome.retryMs);
        return fallback("GitHub rate limit reached");
      }
      if (relOutcome.kind === "permission") return fallback("GitHub App lacks permission to read releases");
      if (relOutcome.kind !== "ok") return fallback(`GitHub returned ${rel.status}`);

      const mk = (tag: string, publishedAt: string | null, notes: string): FollowVersion => ({
        repo: repo.fullName,
        tag,
        series: tagSeries(tag),
        publishedAt,
        notes,
        url: `https://github.com/${repo.fullName}/releases/tag/${encodeURIComponent(tag)}`,
      });

      let items: FollowVersion[] = [];
      if (Array.isArray(relBody.json)) {
        for (const r of relBody.json as Record<string, unknown>[]) {
          if (r.draft === true || typeof r.tag_name !== "string" || r.tag_name === "") continue;
          items.push(mk(r.tag_name, isoOrNull(r.published_at) ?? isoOrNull(r.created_at), plainText(r.body)));
        }
      }
      if (items.length === 0) {
        const tags = await get(repo.installationId, `/repos/${repo.fullName}/tags?per_page=${MAX_VERSIONS_PER_REPO}`);
        const tagsBody = await bodyOf(tags);
        const tagsOutcome = classify(tags, tagsBody.message, deps.now());
        if (tagsOutcome.kind === "rate-limited") {
          remember(limitKey(scope, repo.installationId), true, tagsOutcome.retryMs);
          return fallback("GitHub rate limit reached");
        }
        if (tagsOutcome.kind === "permission") return fallback("GitHub App lacks permission to read tags");
        if (tagsOutcome.kind !== "ok") return fallback(`GitHub returned ${tags.status}`);
        items = Array.isArray(tagsBody.json)
          ? (tagsBody.json as Record<string, unknown>[])
              .filter((t) => typeof t.name === "string" && t.name !== "")
              .map((t) => mk(t.name as string, null, ""))
          : [];
      }
      remember(cacheKey, items, VERSIONS_TTL_MS);
      return { items, asOf: null, error: null };
    } catch {
      return fallback("GitHub did not answer");
    }
  }

  /** Versions of every bound repo, the `v*` series first. */
  async function versions(scope: ReadScope, repos: BoundRepo[]): Promise<FollowVersions> {
    if (repos.length === 0) return { state: "no-repo", asOf: null, items: [], message: null };
    const valid = repos.filter((r) => REPO_RE.test(r.fullName));
    const results = await Promise.all(valid.map((r) => versionsForRepo(scope, r)));
    const errors = results.map((r) => r.error).filter((e): e is string => e !== null);
    const items = results.flatMap((r) => r.items);
    if (errors.length > 0 && errors.length === results.length) {
      return { state: "error", asOf: null, items: [], message: errors[0]! };
    }
    const asOfs = results.map((r) => r.asOf).filter((a): a is string => a !== null).sort();
    const rank = (s: string) => (s === "v" ? 0 : 1);
    items.sort((a, b) => {
      if (a.series !== b.series) return rank(a.series) - rank(b.series) || a.series.localeCompare(b.series);
      return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");
    });
    return {
      state: "ok",
      asOf: asOfs[0] ?? null,
      items,
      message: errors.length ? errors[0]! : null,
    };
  }

  // ---- repo sync readers (KTD8): pinned-sha tree and blob reads, merged PRs ----

  const resetKey = (scope: ReadScope, installationId: number) => key(scope, installationId, "rate-limit-reset");

  function markLimited(scope: ReadScope, installationId: number, res: Response, retryMs: number): string {
    const now = deps.now();
    const header = Number(res.headers.get("x-ratelimit-reset"));
    const headerMs = Number.isFinite(header) && header > 0 ? header * 1000 : Number.NaN;
    const resetMs = !Number.isNaN(headerMs) && headerMs > now ? Math.min(headerMs, now + RATE_LIMIT_MAX_MS) : now + retryMs;
    const window = Math.max(resetMs - now, 1000);
    remember(limitKey(scope, installationId), true, window);
    remember(resetKey(scope, installationId), resetMs, window);
    return iso(resetMs);
  }

  type Requested = { ok: true; json: unknown } | SyncReadFailure;

  /** One GET against a validated repo. Never throws and never carries the token. */
  async function request(scope: ReadScope, repo: BoundRepo, path: string): Promise<Requested> {
    const inst = repo.installationId;
    if (recall<true>(limitKey(scope, inst))?.fresh) {
      const resetMs = recall<number>(resetKey(scope, inst))?.value;
      return { ok: false, reason: "rate_limited", resetAt: iso(resetMs ?? deps.now() + RATE_LIMIT_DEFAULT_MS) };
    }
    try {
      const res = await get(inst, path);
      const body = await bodyOf(res);
      const outcome = classify(res, body.message, deps.now());
      if (outcome.kind === "ok") return { ok: true, json: body.json };
      if (outcome.kind === "rate-limited") {
        return { ok: false, reason: "rate_limited", resetAt: markLimited(scope, inst, res, outcome.retryMs) };
      }
      if (outcome.kind === "permission") return { ok: false, reason: "permission" };
      if (outcome.status === 404) return { ok: false, reason: "not_found" };
      return { ok: false, reason: "error", status: outcome.status };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }

  const validRepo = (repo: BoundRepo) => REPO_RE.test(repo.fullName) && Number.isSafeInteger(repo.installationId);
  const pathSegments = (s: string) => s.split("/").map(encodeURIComponent).join("/");

  async function getDefaultBranchHead(scope: ReadScope, repo: BoundRepo): Promise<SyncRead<DefaultBranchHead>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    const cacheKey = key(scope, repo.installationId, repo.fullName, "head");
    const hit = recall<DefaultBranchHead>(cacheKey);
    if (hit?.fresh) return { ok: true, ...hit.value };

    const meta = await request(scope, repo, `/repos/${repo.fullName}`);
    if (!meta.ok) return meta;
    const branch = (meta.json as { default_branch?: unknown } | null)?.default_branch;
    if (typeof branch !== "string" || branch === "") return MALFORMED;

    const head = await request(scope, repo, `/repos/${repo.fullName}/branches/${pathSegments(branch)}`);
    if (!head.ok) return head;
    const sha = (head.json as { commit?: { sha?: unknown } } | null)?.commit?.sha;
    if (typeof sha !== "string" || !SHA_RE.test(sha)) return MALFORMED;

    remember<DefaultBranchHead>(cacheKey, { branch, sha }, PENDING_TTL_MS);
    return { ok: true, branch, sha };
  }

  async function getPlanTree(scope: ReadScope, repo: BoundRepo, sha: string): Promise<SyncRead<PlanTree>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    if (!SHA_RE.test(sha)) return { ok: false, reason: "invalid_sha" };
    const cacheKey = key(scope, repo.installationId, repo.fullName, "tree", sha.toLowerCase());
    const hit = recall<PlanTree>(cacheKey);
    if (hit?.fresh) return { ok: true, ...hit.value };

    const res = await request(scope, repo, `/repos/${repo.fullName}/git/trees/${sha}?recursive=1`);
    if (!res.ok) return res;
    const json = res.json as { tree?: unknown; truncated?: unknown } | null;
    if (!json || !Array.isArray(json.tree)) return MALFORMED;

    const warnings: SyncWarning[] = [];
    if (json.truncated === true) {
      warnings.push({ code: "tree_truncated", detail: "GitHub truncated the repository tree; some plan files may be missing" });
    }
    const plans: PlanTreeFile[] = [];
    let roadmap: PlanTreeFile | null = null;
    for (const raw of json.tree as Record<string, unknown>[]) {
      if (!raw || raw.type !== "blob" || typeof raw.path !== "string" || typeof raw.sha !== "string") continue;
      if (!SHA_RE.test(raw.sha)) continue;
      const size = typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size >= 0 ? raw.size : 0;
      const file = { path: raw.path, blobSha: raw.sha, size };
      if (raw.path === ROADMAP_PATH) roadmap = file;
      else if (PLAN_PATH_RE.test(raw.path)) plans.push(file);
    }
    plans.sort((a, b) => a.path.localeCompare(b.path));
    if (plans.length > MAX_PLAN_FILES) {
      warnings.push({
        code: "too_many_plan_files",
        detail: `${plans.length} plan files found; only the first ${MAX_PLAN_FILES} by path are read`,
      });
      plans.length = MAX_PLAN_FILES;
    }
    const files = roadmap ? [roadmap, ...plans] : plans;
    const complete = !warnings.some((w) => w.code === "tree_truncated" || w.code === "too_many_plan_files");
    remember<PlanTree>(cacheKey, { files, warnings, complete }, IMMUTABLE_TTL_MS);
    return { ok: true, files, warnings, complete };
  }

  async function getBlob(scope: ReadScope, repo: BoundRepo, blobSha: string, size: number): Promise<SyncRead<BlobRead>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    if (!SHA_RE.test(blobSha)) return { ok: false, reason: "invalid_sha" };
    const tooLarge = (bytes: number): SyncRead<BlobRead> => ({
      ok: true,
      content: null,
      size: bytes,
      warnings: [{ code: "file_too_large", detail: `blob ${blobSha} is ${bytes} bytes; the limit is ${MAX_BLOB_BYTES}`, blobSha }],
    });
    if (!Number.isFinite(size) || size < 0) return { ok: false, reason: "invalid_size" };
    if (size > MAX_BLOB_BYTES) return tooLarge(size);

    const cacheKey = key(scope, repo.installationId, repo.fullName, "blob", blobSha.toLowerCase());
    const hit = recall<BlobRead>(cacheKey);
    if (hit?.fresh) return { ok: true, ...hit.value };

    const res = await request(scope, repo, `/repos/${repo.fullName}/git/blobs/${blobSha}`);
    if (!res.ok) return res;
    const json = res.json as { encoding?: unknown; size?: unknown; content?: unknown } | null;
    const reported = typeof json?.size === "number" ? json.size : size;
    if (reported > MAX_BLOB_BYTES) return tooLarge(reported);
    if (!json || json.encoding !== "base64" || typeof json.content !== "string") return MALFORMED;

    const value: BlobRead = {
      content: Buffer.from(json.content, "base64").toString("utf8"),
      size: reported,
      warnings: [],
    };
    if (reported <= BLOB_CACHE_MAX_BYTES) remember<BlobRead>(cacheKey, value, IMMUTABLE_TTL_MS);
    return { ok: true, ...value };
  }

  async function listMergedPrsSince(
    scope: ReadScope,
    repo: BoundRepo,
    sinceIso: string,
    opts: { defaultBranch: string; perPage?: number },
  ): Promise<SyncRead<MergedPrs>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    const sinceMs = Date.parse(sinceIso);
    if (Number.isNaN(sinceMs)) return { ok: false, reason: "invalid_since" };
    const perPage = clampPerPage(opts.perPage);

    const prs: MergedPr[] = [];
    const warnings: SyncWarning[] = [];
    let scanned = 0;
    for (let page = 1; ; page++) {
      const res = await request(
        scope,
        repo,
        `/repos/${repo.fullName}/pulls?state=closed&sort=updated&direction=desc&per_page=${perPage}&page=${page}`,
      );
      if (!res.ok) return res;
      if (!Array.isArray(res.json)) return MALFORMED;
      const items = res.json as Record<string, unknown>[];
      let reachedOlder = false;
      for (const p of items) {
        scanned++;
        const updatedMs = Date.parse(String(p.updated_at ?? ""));
        if (!Number.isNaN(updatedMs) && updatedMs < sinceMs) reachedOlder = true;
        const mergedAt = isoOrNull(p.merged_at);
        const base = (p.base as { ref?: unknown } | null | undefined)?.ref;
        if (
          mergedAt === null ||
          Date.parse(mergedAt) < sinceMs ||
          base !== opts.defaultBranch ||
          typeof p.number !== "number" ||
          !Number.isSafeInteger(p.number)
        ) {
          continue;
        }
        prs.push({
          number: p.number,
          title: typeof p.title === "string" ? p.title : "",
          body: typeof p.body === "string" ? p.body : "",
          mergeCommitSha: typeof p.merge_commit_sha === "string" ? p.merge_commit_sha : null,
          mergedAt,
          baseRef: base,
        });
      }
      if (reachedOlder || items.length < perPage) break;
      if (scanned >= MAX_SYNC_PRS) {
        warnings.push({
          code: "too_many_prs",
          detail: `stopped after ${scanned} closed pull requests; older merges since ${sinceIso} were not read`,
        });
        break;
      }
    }
    return { ok: true, prs, warnings };
  }

  /** Committer date of one commit, used to bound PR evidence to the pinned plan-tree commit. */
  async function getCommitDate(scope: ReadScope, repo: BoundRepo, sha: string): Promise<SyncRead<{ date: string }>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    if (!SHA_RE.test(sha)) return { ok: false, reason: "invalid_sha" };
    const cacheKey = key(scope, repo.installationId, repo.fullName, "commit-date", sha.toLowerCase());
    const hit = recall<{ date: string }>(cacheKey);
    if (hit?.fresh) return { ok: true, ...hit.value };

    const res = await request(scope, repo, `/repos/${repo.fullName}/commits/${sha}`);
    if (!res.ok) return res;
    const committer = (res.json as { commit?: { committer?: { date?: unknown } } } | null)?.commit?.committer;
    const date = isoOrNull(committer?.date);
    if (date === null) return MALFORMED;
    remember<{ date: string }>(cacheKey, { date }, IMMUTABLE_TTL_MS);
    return { ok: true, date };
  }

  /** Changed filenames of one PR. Read on demand only (KTD3 tie-break). `complete` is false when the page cap truncated the list. */
  async function listPrFiles(
    scope: ReadScope,
    repo: BoundRepo,
    number: number,
    opts: { perPage?: number } = {},
  ): Promise<SyncRead<{ files: string[]; complete: boolean }>> {
    if (!validRepo(repo)) return { ok: false, reason: "invalid_repo" };
    if (!Number.isSafeInteger(number) || number < 1) return { ok: false, reason: "invalid_number" };
    const perPage = clampPerPage(opts.perPage);
    const files: string[] = [];
    let complete = false;
    for (let page = 1; page <= MAX_PR_FILE_PAGES; page++) {
      const res = await request(scope, repo, `/repos/${repo.fullName}/pulls/${number}/files?per_page=${perPage}&page=${page}`);
      if (!res.ok) return res;
      if (!Array.isArray(res.json)) return MALFORMED;
      const items = res.json as { filename?: unknown }[];
      for (const f of items) if (typeof f?.filename === "string") files.push(f.filename);
      if (items.length < perPage) {
        complete = true;
        break;
      }
    }
    return { ok: true, files, complete };
  }

  return {
    ci,
    versions,
    getDefaultBranchHead,
    getPlanTree,
    getBlob,
    listMergedPrsSince,
    listPrFiles,
    getCommitDate,
    clear: () => cache.clear(),
  };
}

export type GithubReads = ReturnType<typeof createGithubReads>;
