import {
  ApiError,
  type ApiClient,
  type RepoStatusView,
  type RepoSyncRow,
} from "./client.js";
import { fail, usage, type CmdCtx, type Command, type FlagValues } from "./commands.js";

const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NEVER_ONBOARD_OWNER = "bartlett-roofs";

export const ONBOARD_LIMITATION =
  "the API does not report whether a repo has docs/plans/*.md or ROADMAP.md before sync is enabled; " +
  "candidates are every connected, allowed-owner repo, and a repo with neither ends as no_sources after its first sync";

function str(flags: FlagValues, name: string): string | undefined {
  const v = flags[name];
  if (typeof v === "string") return v;
  if (Array.isArray(v)) {
    const last = v.at(-1);
    return typeof last === "string" ? last : undefined;
  }
  return undefined;
}

function repoArg(ctx: CmdCtx): string {
  const arg = ctx.args[1];
  if (arg === undefined) throw usage("missing repo (owner/repo)");
  if (!REPO_RE.test(arg)) throw usage(`invalid repo '${arg}' - expected owner/repo`);
  return arg;
}

function emit(ctx: CmdCtx, value: unknown): void {
  ctx.io.out(JSON.stringify(value));
}

function ownerOf(fullName: string): string {
  return fullName.split("/")[0] ?? "";
}

async function findRepo(client: ApiClient, fullName: string): Promise<RepoSyncRow> {
  const { repos } = await client.listRepos();
  const want = fullName.toLowerCase();
  const hit = repos.find((r) => r.fullName.toLowerCase() === want);
  if (!hit) throw new ApiError(404, "NOT_FOUND", `repo '${fullName}' not linked`);
  return hit;
}

function table(headers: string[], rows: string[][]): string[] {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i] ?? 0)).join("  ").trimEnd();
  return [line(headers), ...rows.map(line)];
}

const yn = (b: boolean) => (b ? "yes" : "no");

function renderList(ctx: CmdCtx, repos: RepoSyncRow[]): void {
  if (repos.length === 0) {
    ctx.io.out("no repos connected");
    return;
  }
  const rows = repos.map((r) => [
    r.fullName,
    r.syncEnabled ? r.syncStatus : "off",
    r.stale ? "stale" : "",
    String(r.warningCount),
    yn(r.ownerAllowed),
    r.lastSyncedSha ? r.lastSyncedSha.slice(0, 7) : "-",
  ]);
  for (const l of table(["REPO", "SYNC", "STALE", "WARN", "ALLOWED", "SHA"], rows)) ctx.io.out(l);
}

function renderStatus(ctx: CmdCtx, s: RepoStatusView): void {
  ctx.io.out(
    `${s.repo}: ${s.status}${s.stale ? " (stale)" : ""}` +
      `${s.lastSyncedSha ? ` @ ${s.lastSyncedSha.slice(0, 7)}` : ""}` +
      `${s.errorCode ? ` error ${s.errorCode}` : ""}`,
  );
  for (const p of s.plans) {
    ctx.io.out(
      `  ${p.path} [${p.scope}] units ${p.units.done}/${p.units.total}` +
        ` reqs ${p.requirements.done}/${p.requirements.total}` +
        `${p.warnings.length ? ` warnings ${p.warnings.length}` : ""}`,
    );
    for (const w of p.warnings) ctx.io.out(`    warning: ${w}`);
    for (const it of p.items ?? []) {
      const pr = it.evidence.prNumber ? ` #${it.evidence.prNumber}` : "";
      ctx.io.out(`    ${it.id} ${it.issueKey} ${it.state} (${it.evidence.source}${pr}) ${it.title}`);
    }
  }
}

async function resolveProject(client: ApiClient, ref: string): Promise<string> {
  if (UUID_RE.test(ref)) return ref;
  const { projects } = await client.listProjects();
  const want = ref.trim().toLowerCase();
  const hits = projects.filter((p) => p.name.trim().toLowerCase() === want);
  if (hits.length === 0) throw new ApiError(404, "NOT_FOUND", `project '${ref}' not found`);
  if (hits.length > 1) throw usage(`project name '${ref}' is ambiguous - pass the project id`);
  return hits[0]!.id;
}

interface OnboardRow {
  repo: string;
  allowed: boolean;
  enabled: boolean;
  action: "enable" | "none" | "skip";
  reason: string;
  result?: "enabled" | "failed" | "not_attempted";
  error?: string;
}

async function planOnboard(client: ApiClient, owner: string): Promise<OnboardRow[]> {
  const { repos } = await client.listRepos();
  const want = owner.toLowerCase();
  const rows: OnboardRow[] = [];
  for (const r of repos) {
    const o = ownerOf(r.fullName).toLowerCase();
    if (o !== want || o === NEVER_ONBOARD_OWNER) continue;
    const base = { repo: r.fullName, allowed: r.ownerAllowed, enabled: r.syncEnabled };
    if (!r.enabled) {
      rows.push({ ...base, action: "skip", reason: "not connected" });
    } else if (!r.ownerAllowed) {
      rows.push({ ...base, action: "skip", reason: "owner not on the allowed list" });
    } else if (r.syncEnabled) {
      rows.push({ ...base, action: "none", reason: "already enabled" });
    } else {
      try {
        const preview = await client.syncRepo({ fullName: r.fullName, enabled: true, mode: "dry_run" });
        if (preview.next?.willSync) rows.push({ ...base, action: "enable", reason: "dry run ok" });
        else rows.push({ ...base, action: "skip", reason: "dry run: would not sync" });
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) throw err;
        const code = err instanceof ApiError ? err.code : "ERROR";
        rows.push({ ...base, action: "skip", reason: `dry run failed: ${code}` });
      }
    }
  }
  return rows.sort((a, b) => a.repo.localeCompare(b.repo));
}

async function applyOnboard(client: ApiClient, rows: OnboardRow[]): Promise<void> {
  for (const row of rows) {
    if (row.action !== "enable") continue;
    try {
      await client.syncRepo({ fullName: row.repo, enabled: true, mode: "apply" });
      row.result = "enabled";
    } catch (err) {
      if (err instanceof ApiError && err.code === "FORBIDDEN_ROLE") {
        for (const r of rows) if (r.action === "enable" && r.result === undefined) r.result = "not_attempted";
        throw err;
      }
      row.result = "failed";
      row.error = err instanceof ApiError ? `${err.code}: ${err.message}` : String(err);
    }
  }
}

async function onboard(ctx: CmdCtx): Promise<void> {
  const owner = str(ctx.flags, "owner");
  if (!owner) throw usage("--owner <github-login> is required");
  if (owner.toLowerCase() === NEVER_ONBOARD_OWNER) {
    throw usage("Bartlett-Roofs repos stay out of this workspace and are never onboarded");
  }
  const apply = ctx.flags.apply === true;
  const rows = await planOnboard(ctx.client, owner);
  const candidates = rows.filter((r) => r.action === "enable");
  let aborted: ApiError | undefined;
  if (apply) {
    try {
      await applyOnboard(ctx.client, rows);
    } catch (err) {
      if (err instanceof ApiError && err.code === "FORBIDDEN_ROLE") aborted = err;
      else throw err;
    }
  }
  if (ctx.json) {
    emit(ctx, { owner, mode: apply ? "apply" : "dry_run", note: ONBOARD_LIMITATION, rows });
  } else {
    const out = rows.map((r) => [
      r.repo,
      yn(r.allowed),
      yn(r.enabled),
      r.result ? `${r.action} -> ${r.result}` : r.action,
      r.error ?? r.reason,
    ]);
    if (out.length === 0) ctx.io.out(`no connected repos owned by ${owner}`);
    else for (const l of table(["REPO", "ALLOWED", "ENABLED", "ACTION", "NOTE"], out)) ctx.io.out(l);
    ctx.io.out(`note: ${ONBOARD_LIMITATION}`);
    if (!apply) ctx.io.out(`dry run: ${candidates.length} repo(s) would be enabled; re-run with --apply (owner/admin human token)`);
  }
  if (aborted) {
    throw new ApiError(
      aborted.status,
      aborted.code,
      `${aborted.message} - enabling needs an owner/admin human credential; nothing was enabled`,
      aborted.details,
    );
  }
  const failed = rows.filter((r) => r.result === "failed").length;
  if (failed > 0) throw fail(failed === 1 ? "1 repo failed to enable" : `${failed} repos failed to enable`);
}

export const reposCmd: Command = {
  usage:
    "tallyline repos list | status <owner/repo> [--items] | enable <owner/repo> [--apply] [--disable] | " +
    "link <owner/repo> --project <name|id> | resync <owner/repo> | onboard --owner <login> [--apply]",
  summary:
    "repo roadmap sync (one-way: the repo is the source of truth). enable and onboard are dry runs " +
    "unless --apply, which needs an owner/admin human token. Synced issues refuse state/title/" +
    "description/milestone edits with REPO_OWNED; edit the repo file instead. --json on all.",
  options: {
    apply: { type: "boolean" },
    disable: { type: "boolean" },
    items: { type: "boolean" },
    project: { type: "string" },
    owner: { type: "string" },
  },
  needsApi: true,
  async run(ctx) {
    const sub = ctx.args[0];
    switch (sub) {
      case "list": {
        const { repos } = await ctx.client.listRepos();
        if (ctx.json) emit(ctx, { repos });
        else renderList(ctx, repos);
        return;
      }
      case "status": {
        const repo = await findRepo(ctx.client, repoArg(ctx));
        const view = await ctx.client.repoStatus(repo.id, ctx.flags.items === true ? "items" : "summary");
        if (ctx.json) emit(ctx, view);
        else renderStatus(ctx, view);
        return;
      }
      case "enable": {
        const fullName = repoArg(ctx);
        const apply = ctx.flags.apply === true;
        const res = await ctx.client.syncRepo({
          fullName,
          enabled: ctx.flags.disable !== true,
          mode: apply ? "apply" : "dry_run",
        });
        if (ctx.json) {
          emit(ctx, res);
          return;
        }
        if (res.applied) {
          ctx.io.out(`${res.fullName}: sync ${res.current.syncEnabled ? "enabled" : "disabled"} (${res.current.syncStatus})`);
        } else {
          const n = res.next;
          ctx.io.out(
            `dry run ${res.fullName}: sync ${n?.syncEnabled ? "on" : "off"}, ` +
              `${n?.willSync ? "would sync" : "would not sync"}${res.ownerAllowed ? "" : " (owner not allowed)"}; re-run with --apply to write`,
          );
        }
        return;
      }
      case "link": {
        const fullName = repoArg(ctx);
        const ref = str(ctx.flags, "project");
        if (!ref) throw usage("--project <name|id> is required");
        const projectId = await resolveProject(ctx.client, ref);
        const row = await ctx.client.linkRepoProject(fullName, projectId);
        if (ctx.json) emit(ctx, row);
        else ctx.io.out(`${row.fullName} -> project ${projectId}`);
        return;
      }
      case "resync": {
        const res = await ctx.client.resyncRepo(repoArg(ctx));
        if (ctx.json) emit(ctx, res);
        else {
          const coalesced = typeof res.coalesced === "string" ? ` (coalesced: ${res.coalesced})` : "";
          ctx.io.out(`${res.queued === true ? "queued" : "not queued"}${coalesced}`);
        }
        return;
      }
      case "onboard":
        return onboard(ctx);
      default:
        throw usage(sub === undefined ? "missing subcommand (list|status|enable|link|resync|onboard)" : `unknown repos subcommand '${sub}'`);
    }
  },
};
