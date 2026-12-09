import { zValidator } from "@hono/zod-validator";
import { and, eq, isNull, lte, ne, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db/client.js";
import {
  githubInstallations,
  githubRepos,
  githubWebhookEvents,
  repoPlanSources,
  teams,
} from "../db/schema.js";
import { config_ } from "../env.js";
import { HttpError } from "../lib/errors.js";
import { clock } from "../services/clock.js";
import {
  convertManifestCode,
  fetchAppInstallation,
  githubAppConfigured,
  type ManifestConversion,
} from "../services/github-sync.js";
import {
  signManifestState,
  verifyManifestState,
} from "../services/github-manifest.js";
import { requireRole } from "../services/members.js";
import {
  backfillRepoProjects,
  getWorkspaceProject,
  fillProjectIconFromRepo,
} from "../services/repo-projects.js";
import {
  ownerAllowed,
  PENDING_RESYNC,
  RESYNC_MIN_INTERVAL_MS,
  syncInFlight,
} from "../services/repo-sync-sweep.js";
import {
  repoListSyncFields,
  repoSyncStatus,
  warningCountsByRepo,
} from "../services/repo-sync-status.js";
import { requireWorkspace } from "./workspaces.js";

const repoBodySchema = z.object({
  fullName: z
    .string()
    .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, "expected 'owner/repo'"),
  teamKey: z
    .string()
    .regex(/^[A-Z][A-Z0-9]*$/)
    .optional(),
});

const syncBodySchema = z.object({
  fullName: repoBodySchema.shape.fullName,
  enabled: z.boolean(),
  mode: z.enum(["dry_run", "apply"]).default("apply"),
});

const resyncBodySchema = z.object({ fullName: repoBodySchema.shape.fullName });

type RepoRow = typeof githubRepos.$inferSelect;

const syncState = (r: RepoRow) => ({
  syncEnabled: r.syncEnabled,
  syncStatus: r.syncStatus,
  connected: r.enabled,
  lastSyncedSha: r.lastSyncedSha,
  syncedAt: r.syncedAt,
  errorCode: r.syncErrorCode,
});

const runState = (r: RepoRow) => ({
  fullName: r.fullName,
  status: r.syncStatus,
  lastSyncedSha: r.lastSyncedSha,
  syncedAt: r.syncedAt,
  errorCode: r.syncErrorCode,
  attempts: r.syncAttempts,
  nextSyncAt: r.nextSyncAt,
});

async function findRepo(workspaceId: string, fullName: string): Promise<RepoRow> {
  const [row] = await db
    .select()
    .from(githubRepos)
    .where(and(eq(githubRepos.workspaceId, workspaceId), eq(githubRepos.fullName, fullName)))
    .limit(1);
  if (!row) throw new HttpError(404, "NOT_FOUND", `repo '${fullName}' not linked`);
  return row;
}

/** The same repo shape GET /github/repos returns, so every repo route agrees. */
async function repoView(ws: { id: string; repoSyncAllowedOwners: readonly string[] }, row: RepoRow) {
  const warnings = await warningCountsByRepo(ws.id);
  return repoListSyncFields(row, ws.repoSyncAllowedOwners, warnings.get(row.id) ?? 0, clock.ms());
}

const ownerNotAllowed = (fullName: string) =>
  new HttpError(
    403,
    "OWNER_NOT_ALLOWED",
    `owner '${fullName.split("/")[0]}' is not on this workspace's repo sync allowed-owner list`,
  );

export const githubRoutes = new Hono()
  // manifest flow: self-hosters POST this to github.com/apps/new to create
  // their own GitHub App with the right permissions/URLs preconfigured
  .get("/workspaces/:ws/github/manifest", async (c) => {
    const ws = await requireWorkspace(c);
    const base = config_.apiBaseUrl;
    return c.json({
      name: "tallyline",
      url: base,
      hook_attributes: {
        url: `${base}/webhooks/github`,
        active: true,
      },
      // real public route (GET /github/manifest/callback/:state) — the
      // signed state binds the flow to this workspace; GitHub appends ?code=
      redirect_url: `${base}/github/manifest/callback/${signManifestState(ws.id)}`,
      public: false,
      default_permissions: {
        issues: "write",
        pull_requests: "read",
        checks: "read",
        contents: "read",
        metadata: "read",
      },
      default_events: [
        "installation",
        "installation_repositories",
        "issues",
        "issue_comment",
        "pull_request",
        "pull_request_review",
        "push",
      ],
    });
  })
  .get("/workspaces/:ws/github/install-url", async (c) => {
    await requireWorkspace(c);
    if (!config_.githubAppSlug) {
      throw new HttpError(503, "GITHUB_NOT_CONFIGURED", "GITHUB_APP_SLUG not set");
    }
    return c.json({
      installUrl: `https://github.com/apps/${config_.githubAppSlug}/installations/new`,
    });
  })
  // bind an installation. GitHub's Setup URL lands on a WEB page (it cannot
  // carry our credentials); that page POSTs here with the user's session.
  // Binds the installation to this workspace and backfills repos from the
  // stored installation.created delivery (which arrives unbound). State
  // changing, so POST-only, owner/admin only, JSON body only (a cross-site
  // form cannot send it; session cookies are SameSite=Lax).
  .post(
    "/workspaces/:ws/github/setup",
    zValidator(
      "json",
      z.object({ installationId: z.number().int().positive() }),
      (result) => {
        if (!result.success) {
          throw new HttpError(
            400,
            "MALFORMED_SETUP",
            "body must be {installationId: <positive integer>}",
          );
        }
      },
    ),
    async (c) => {
    const ws = await requireWorkspace(c);
    requireRole(c, "admin");
    const { installationId } = c.req.valid("json");
    // anyone can put any installation_id in this URL — prove the installation
    // belongs to THIS GitHub App before binding it (PLAN-006)
    if (!githubAppConfigured()) {
      throw new HttpError(
        503,
        "GITHUB_APP_NOT_CONFIGURED",
        "GITHUB_APP_ID / GITHUB_APP_PRIVATE_KEY not set — cannot verify the installation",
      );
    }
    let verified: { id: number; accountLogin: string } | null;
    try {
      verified = await fetchAppInstallation(installationId);
    } catch (err) {
      console.error("github setup: installation lookup failed", err);
      throw new HttpError(502, "GITHUB_ERROR", "could not verify installation with GitHub");
    }
    if (!verified) {
      throw new HttpError(
        404,
        "NOT_FOUND",
        `installation ${installationId} does not belong to this GitHub App`,
      );
    }
    const accountLogin = verified.accountLogin;

    // first writer wins; another workspace cannot take over a bound installation
    await db
      .insert(githubInstallations)
      .values({ workspaceId: ws.id, installationId, accountLogin })
      .onConflictDoNothing({ target: githubInstallations.installationId });
    const [bound] = await db
      .select()
      .from(githubInstallations)
      .where(eq(githubInstallations.installationId, installationId))
      .limit(1);
    if (!bound || bound.workspaceId !== ws.id) {
      throw new HttpError(
        409,
        "INSTALLATION_BOUND",
        `installation ${installationId} is already bound to another workspace`,
      );
    }
    await db
      .update(githubInstallations)
      .set({ accountLogin })
      .where(eq(githubInstallations.id, bound.id));

    // backfill repos captured in the delivery log before binding
    const deliveries = await db
      .select()
      .from(githubWebhookEvents)
      .where(
        and(
          eq(githubWebhookEvents.eventType, "installation"),
          isNull(githubWebhookEvents.processedAt),
        ),
      );
    for (const d of deliveries) {
      if (!d.payload) continue; // cleared by retention (never true for unprocessed)
      const p = d.payload as {
        installation?: { id: number };
        repositories?: { id: number; full_name?: string; name: string }[];
      };
      if (p.installation?.id !== installationId) continue;
      for (const repo of p.repositories ?? []) {
        const fullName = repo.full_name ?? repo.name;
        await db
          .insert(githubRepos)
          .values({
            workspaceId: ws.id,
            installationId,
            repoId: repo.id,
            fullName,
            enabled: false,
          })
          .onConflictDoNothing();
      }
      await db
        .update(githubWebhookEvents)
        .set({ processedAt: clock.now() })
        .where(eq(githubWebhookEvents.id, d.id));
    }

    return c.json({ ok: true, installationId, workspace: ws.slug });
    },
  )
  .get("/workspaces/:ws/github/repos", async (c) => {
    const ws = await requireWorkspace(c);
    const rows = await db
      .select()
      .from(githubRepos)
      .where(eq(githubRepos.workspaceId, ws.id));
    const warnings = await warningCountsByRepo(ws.id);
    const nowMs = clock.ms();
    return c.json({
      repos: rows.map((r) => repoListSyncFields(r, ws.repoSyncAllowedOwners, warnings.get(r.id) ?? 0, nowMs)),
    });
  })
  // per-repo sync status for any member or read-scope agent key. The repo id is
  // the github_repos uuid; an id from another workspace is a plain 404.
  .get(
    "/workspaces/:ws/github/repos/:repoId/status",
    zValidator("query", z.object({ detail: z.enum(["summary", "items"]).default("summary") }), (result) => {
      if (!result.success) {
        throw new HttpError(400, "MALFORMED_QUERY", "detail must be summary or items");
      }
    }),
    async (c) => {
      const ws = await requireWorkspace(c);
      const repoId = c.req.param("repoId");
      const notFound = new HttpError(404, "NOT_FOUND", "repo not linked");
      if (!z.string().uuid().safeParse(repoId).success) throw notFound;
      const view = await repoSyncStatus(ws.id, repoId, c.req.valid("query").detail, clock.ms());
      if (!view) throw notFound;
      return c.json(view);
    },
  )
  .post(
    "/workspaces/:ws/github/repos/connect",
    zValidator("json", repoBodySchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const { fullName, teamKey } = c.req.valid("json");
      let teamId: string | null = null;
      if (teamKey) {
        const [team] = await db
          .select()
          .from(teams)
          .where(and(eq(teams.workspaceId, ws.id), eq(teams.key, teamKey)))
          .limit(1);
        if (!team) {
          throw new HttpError(404, "NOT_FOUND", `team '${teamKey}' not found`);
        }
        teamId = team.id;
      }
      const [row] = await db
        .insert(githubRepos)
        .values({ workspaceId: ws.id, fullName, teamId, enabled: true })
        .onConflictDoUpdate({
          target: [githubRepos.workspaceId, githubRepos.fullName],
          set: { enabled: true, teamId },
        })
        .returning();
      return c.json(await repoView(ws, row!));
    },
  )
  .post(
    "/workspaces/:ws/github/repos/project",
    zValidator(
      "json",
      z.object({
        fullName: repoBodySchema.shape.fullName,
        projectId: z.uuid().nullable(),
      }),
    ),
    async (c) => {
      const ws = await requireWorkspace(c);
      requireRole(c, "admin");
      const { fullName, projectId } = c.req.valid("json");
      if (projectId) await getWorkspaceProject(ws.id, projectId);
      const [row] = await db
        .update(githubRepos)
        .set({ projectId })
        .where(
          and(
            eq(githubRepos.workspaceId, ws.id),
            eq(githubRepos.fullName, fullName),
          ),
        )
        .returning();
      if (!row) {
        throw new HttpError(404, "NOT_FOUND", `repo '${fullName}' not linked`);
      }
      if (projectId) await fillProjectIconFromRepo(db, projectId, fullName);
      return c.json(await repoView(ws, row));
    },
  )
  // dry run unless `apply: true`; `map` is repo full name -> project id
  .post(
    "/workspaces/:ws/github/repos/backfill",
    zValidator(
      "json",
      z.object({
        map: z.record(repoBodySchema.shape.fullName, z.uuid()).default({}),
        apply: z.boolean().default(false),
      }),
    ),
    async (c) => {
      const ws = await requireWorkspace(c);
      requireRole(c, "admin");
      const { map, apply } = c.req.valid("json");
      return c.json(await backfillRepoProjects(ws.id, map, apply));
    },
  )
  // enable or disable roadmap sync for a linked repo (KTD11). Applying is an
  // owner/admin human decision; any write-scoped caller, agents included, may
  // preview with mode: dry_run. The setting survives disconnect.
  .post(
    "/workspaces/:ws/github/repos/sync",
    zValidator("json", syncBodySchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const { fullName, enabled, mode } = c.req.valid("json");
      if (mode === "apply") requireRole(c, "admin");
      const repo = await findRepo(ws.id, fullName);
      const allowed = ownerAllowed(repo.fullName, ws.repoSyncAllowedOwners);

      if (mode === "dry_run") {
        return c.json({
          applied: false,
          fullName: repo.fullName,
          ownerAllowed: allowed,
          current: syncState(repo),
          next: {
            syncEnabled: enabled,
            syncStatus: enabled ? (repo.syncEnabled ? repo.syncStatus : "never_synced") : "disabled",
            willSync: enabled && allowed && repo.enabled,
          },
        });
      }

      if (enabled && !allowed) throw ownerNotAllowed(repo.fullName);
      if (enabled === repo.syncEnabled) {
        return c.json({ applied: true, fullName: repo.fullName, ownerAllowed: allowed, current: syncState(repo) });
      }
      // every enable or disable bumps the claim generation, so a run that
      // started before it can no longer write. Re-enabling also forgets each
      // source's blob sha: edits made to mirrored issues while sync was off
      // are then reconciled instead of skipped as unchanged.
      const row = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(githubRepos)
          .set({
            syncEnabled: enabled,
            syncStatus: enabled ? "never_synced" : "disabled",
            syncErrorCode: null,
            syncAttempts: 0,
            nextSyncAt: null,
            pendingSha: enabled ? PENDING_RESYNC : null,
            syncClaimGen: sql`${githubRepos.syncClaimGen} + 1`,
          })
          .where(and(eq(githubRepos.id, repo.id), eq(githubRepos.workspaceId, ws.id)))
          .returning();
        if (enabled) {
          await tx
            .update(repoPlanSources)
            .set({ blobSha: null })
            .where(and(eq(repoPlanSources.repoId, repo.id), eq(repoPlanSources.workspaceId, ws.id)));
        }
        return updated;
      });
      return c.json({ applied: true, fullName: repo.fullName, ownerAllowed: allowed, current: syncState(row!) });
    },
  )
  // ask for a sync on the next sweep tick. Coalesces with a run in flight and
  // with a request made inside the last minute: both return the current run.
  .post(
    "/workspaces/:ws/github/repos/resync",
    zValidator("json", resyncBodySchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const { fullName } = c.req.valid("json");
      const repo = await findRepo(ws.id, fullName);
      if (!repo.syncEnabled) {
        throw new HttpError(409, "SYNC_DISABLED", `sync is not enabled for '${fullName}'`);
      }
      if (!ownerAllowed(repo.fullName, ws.repoSyncAllowedOwners)) throw ownerNotAllowed(repo.fullName);

      const now = clock.now();
      const [queued] = await db
        .update(githubRepos)
        .set({ pendingSha: sql`coalesce(${githubRepos.pendingSha}, ${PENDING_RESYNC})`, lastResyncAt: now })
        .where(
          and(
            eq(githubRepos.id, repo.id),
            eq(githubRepos.workspaceId, ws.id),
            or(
              sql`${githubRepos.lastResyncAt} is null`,
              lte(githubRepos.lastResyncAt, new Date(now.getTime() - RESYNC_MIN_INTERVAL_MS)),
            ),
            or(
              ne(githubRepos.syncStatus, "syncing"),
              sql`${githubRepos.nextSyncAt} is null`,
              lte(githubRepos.nextSyncAt, now),
            ),
          ),
        )
        .returning();
      if (queued) return c.json({ ...runState(queued), queued: true, coalesced: null });

      const current = await findRepo(ws.id, fullName);
      const coalesced = syncInFlight(current, now.getTime()) ? "in_flight" : "recent";
      return c.json({ ...runState(current), queued: false, coalesced });
    },
  )
  .post(
    "/workspaces/:ws/github/repos/disconnect",
    zValidator("json", repoBodySchema),
    async (c) => {
      const ws = await requireWorkspace(c);
      const { fullName } = c.req.valid("json");
      const [row] = await db
        .update(githubRepos)
        .set({ enabled: false })
        .where(
          and(
            eq(githubRepos.workspaceId, ws.id),
            eq(githubRepos.fullName, fullName),
          ),
        )
        .returning();
      if (!row) {
        throw new HttpError(404, "NOT_FOUND", `repo '${fullName}' not linked`);
      }
      return c.json(await repoView(ws, row));
    },
  );

const esc = (v: string) =>
  v.replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!,
  );

function credentialsPage(app: ManifestConversion): string {
  const row = (label: string, value: string) =>
    `<h3>${esc(label)}</h3><pre>${esc(value)}</pre>`;
  const env = [
    `GITHUB_APP_ID=${app.id}`,
    `GITHUB_APP_SLUG=${app.slug}`,
    `GITHUB_WEBHOOK_SECRET=${app.webhookSecret}`,
    `GITHUB_APP_PRIVATE_KEY="${app.pem.trim().replace(/\n/g, "\\n")}"`,
  ].join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GitHub App created</title>
<style>body{font:15px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem}pre{background:#f4f4f5;padding:.75rem;overflow:auto;white-space:pre-wrap;word-break:break-all}.warn{border-left:4px solid #b45309;padding:.25rem .75rem;background:#fffbeb}</style>
</head><body>
<h1>GitHub App &ldquo;${esc(app.name)}&rdquo; created</h1>
<p class="warn"><strong>Copy these now.</strong> Tallyline stores none of them and this page cannot be shown again. Put them in your API environment, restart the API, then install the App.</p>
${row("Environment", env)}
${row("App ID", String(app.id))}
${row("Webhook secret", app.webhookSecret)}
${row("Client ID", app.clientId)}
${row("Client secret", app.clientSecret)}
${row("Private key (PEM)", app.pem)}
<p><a href="${esc(app.htmlUrl)}" rel="noreferrer">Open the App on GitHub</a></p>
</body></html>`;
}

// Public (no session) — GitHub redirects the operator's browser here after
// they approve the manifest. The signed `state` path segment authorises it;
// the single-use `code` is exchanged for the App credentials, which are
// shown once and never stored.
export const githubPublicRoutes = new Hono().get(
  "/manifest/callback/:state",
  async (c) => {
    const wantsJson = (c.req.header("accept") ?? "").includes("application/json");
    const fail = (status: 400 | 502, code: string, message: string) =>
      wantsJson
        ? c.json({ error: { code, message } }, status)
        : c.html(
            `<!doctype html><title>GitHub App setup failed</title><p>${esc(message)}</p>`,
            status,
          );

    if (!verifyManifestState(c.req.param("state"))) {
      return fail(400, "INVALID_STATE", "setup link is invalid or expired — start again from Settings");
    }
    const code = c.req.query("code");
    if (!code) return fail(400, "MALFORMED_CALLBACK", "missing code");

    let app: ManifestConversion | null;
    try {
      app = await convertManifestCode(code);
    } catch (err) {
      console.error("github manifest: conversion failed", err);
      return fail(502, "GITHUB_ERROR", "GitHub did not accept the manifest code");
    }
    if (!app) return fail(400, "INVALID_CODE", "manifest code is invalid, expired or already used");

    c.header("cache-control", "no-store");
    c.header("referrer-policy", "no-referrer");
    c.header("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'");
    return wantsJson ? c.json(app) : c.html(credentialsPage(app));
  },
);
