import { readEnv } from "@tallyline/types";
import { config } from "dotenv";
import { parseKeyExpiryDays } from "./lib/key-expiry.js";
import { assertProductionSecrets, DEV_JWT_SECRET, warnMissingProviderSecrets } from "./lib/startup-guard.js";

config({ path: new URL("../../../.env", import.meta.url) });

// AI assist defaults (S3 model refresh, 2026-11). Cheap, open-weight, text-only,
// structured outputs, 262k context; the fallbacks are OpenRouter's native
// `models` chain, tried in order when the primary is down or rate limited.
export const DEFAULT_LLM_MODEL = "nvidia/nemotron-3.5-lightning";
export const DEFAULT_LLM_FALLBACKS = ["google/gemma-4-26b-a4b-it", "deepseek/deepseek-v4-flash"] as const;

/** comma list of model ids; "none" turns fallbacks off */
export function parseModelList(raw: string): string[] {
  if (raw.trim().toLowerCase() === "none") return [];
  return [...new Set(raw.split(",").map((m) => m.trim()).filter(Boolean))];
}

const env = (key: string, fallback?: string): string => {
  const value = readEnv(process.env, key) ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value;
};

// production boot refuses unset/default/weak secrets (see lib/startup-guard.ts)
assertProductionSecrets({
  nodeEnv: process.env.NODE_ENV,
  jwtSecret: readEnv(process.env, "JWT_SECRET"),
  authSecretKey: readEnv(process.env, "AUTH_SECRET_KEY"),
});
// optional, but say so once at boot instead of only when a save fails
warnMissingProviderSecrets({
  nodeEnv: process.env.NODE_ENV,
  jwtSecret: readEnv(process.env, "JWT_SECRET"),
  authSecretKey: readEnv(process.env, "AUTH_SECRET_KEY"),
});

const apiBaseUrl = env("API_BASE_URL", "http://localhost:4000").replace(/\/+$/, "");

/** Comma-separated https origins only (no path); used for extra MCP/OAuth public hostnames. */
function parseMcpPublicOrigins(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const out: string[] = [];
  for (const part of trimmed.split(",")) {
    const item = part.trim();
    if (!item) continue;
    let u: URL;
    try {
      u = new URL(item);
    } catch {
      throw new Error(`MCP_PUBLIC_ORIGINS: invalid URL: ${item}`);
    }
    if (u.protocol !== "https:") {
      throw new Error(`MCP_PUBLIC_ORIGINS: must use https: ${item}`);
    }
    if (u.username || u.password || u.hash) {
      throw new Error(`MCP_PUBLIC_ORIGINS: must not include userinfo or fragment: ${item}`);
    }
    if (u.pathname !== "/" && u.pathname !== "") {
      throw new Error(`MCP_PUBLIC_ORIGINS: must be an origin without a path: ${item}`);
    }
    if (u.search) {
      throw new Error(`MCP_PUBLIC_ORIGINS: must not include a query: ${item}`);
    }
    out.push(`${u.protocol}//${u.host}`);
  }
  return [...new Set(out)];
}

export const config_ = {
  port: Number(env("API_PORT", "4000")),
  databaseUrl: env(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/tallyline",
  ),
  jwtSecret: env("JWT_SECRET", DEV_JWT_SECRET),
  rateLimitPerMin: Number(env("RATE_LIMIT_PER_MIN", "600")),
  // expiry applied to a newly minted or rotated agent key when the caller
  // gives none (days; 0 = keys never expire by default)
  agentKeyDefaultExpiryDays: parseKeyExpiryDays(
    readEnv(process.env, "AGENT_KEY_DEFAULT_EXPIRY_DAYS"),
  ),
  // unauthenticated traffic per client IP (and failed-credential attempts)
  rateLimitAnonPerMin: Number(env("RATE_LIMIT_ANON_PER_MIN", "120")),
  // login / bootstrap / invite-accept / OAuth start+callback per client IP
  rateLimitAuthPerMin: Number(env("RATE_LIMIT_AUTH_PER_MIN", "30")),
  // public intake reports per credential (not per IP: one embedding app may
  // report from a fleet behind one egress address); 0 disables
  intakeRatePerMin: Number(env("INTAKE_RATE_PER_MIN", "60")),
  // GlitchTip webhook, per integration (not per IP: GlitchTip egresses from
  // one address for every workspace). Deliveries per minute and issues
  // created per hour; 0 disables either cap.
  glitchtipRatePerMin: Number(env("GLITCHTIP_RATE_PER_MIN", "60")),
  glitchtipIssuesPerHour: Number(env("GLITCHTIP_ISSUES_PER_HOUR", "100")),
  // Sentry signs its webhooks with this shared secret (HMAC-SHA256). Empty
  // means Sentry deliveries are refused; GlitchTip needs nothing here.
  sentrySigningSecret: env("SENTRY_SIGNING_SECRET", ""),
  // dispatch ack window: a dispatch still `queued` this long is dead —
  // delivery retries (max ~7.5 min) must finish inside it. 0 disables.
  dispatchAckTimeoutMs: Number(env("DISPATCH_ACK_TIMEOUT_MS", "600000")),
  // agent session windows (plan L1): first activity must land inside the
  // ack window; it matches the dispatch delivery budget so slow local
  // runners (15 s poll) and retrying webhooks (first retry at 30 s) are not
  // staled early. An active session quiet past the idle window is marked
  // stale. 0 disables either sweep.
  sessionAckTimeoutMs: Number(env("SESSION_ACK_TIMEOUT_MS", "600000")),
  sessionIdleTimeoutMs: Number(env("SESSION_IDLE_TIMEOUT_MS", "1800000")),
  // a session waiting on a human answer (elicitation) goes stale after a day
  sessionInputTimeoutMs: Number(env("SESSION_INPUT_TIMEOUT_MS", "86400000")),
  apiBaseUrl,
  // MCP remote endpoint + OAuth authorization server (PLAN-010/011). The
  // issuer is apiBaseUrl; the resource is the canonical MCP endpoint URL that
  // access tokens are audience-bound to.
  mcpResourceUrl: env("MCP_RESOURCE_URL", `${apiBaseUrl}/mcp`).replace(/\/+$/, ""),
  // Extra https origins that serve the same MCP + OAuth AS (Host must match).
  mcpPublicOrigins: parseMcpPublicOrigins(env("MCP_PUBLIC_ORIGINS", "")),
  // browser Origins allowed to call /mcp (DNS-rebinding guard); requests with
  // no Origin (every non-browser MCP client) are always allowed
  mcpAllowedOrigins: env(
    "MCP_ALLOWED_ORIGINS",
    "https://claude.ai,https://chatgpt.com",
  )
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean),
  // github_webhook_events retention (services/retention.ts): payloads are
  // cleared after the TTL; rows (delivery ids) are deleted after the window.
  webhookEventPayloadTtlHours: Number(env("WEBHOOK_EVENT_PAYLOAD_TTL_HOURS", "24")),
  webhookEventRetentionDays: Number(env("WEBHOOK_EVENT_RETENTION_DAYS", "7")),
  githubAppSlug: env("GITHUB_APP_SLUG", ""),
  githubWebhookSecret: env("GITHUB_WEBHOOK_SECRET", ""),

  githubAppId: env("GITHUB_APP_ID", ""),
  // PEM may arrive env-encoded with literal \n separators (common for
  // GitHub App keys in .env files / secret stores)
  githubAppPrivateKey: env("GITHUB_APP_PRIVATE_KEY", "").replace(
    /\\n/g,
    "\n",
  ),

  // Slack app — empty means every slack surface is off
  slackBotToken: env("SLACK_BOT_TOKEN", ""),
  slackSigningSecret: env("SLACK_SIGNING_SECRET", ""),
  // the tallyline workspace this Slack app reports into
  slackWorkspaceSlug: env("SLACK_WORKSPACE_SLUG", ""),
  slackIntakeEmoji: env("SLACK_INTAKE_EMOJI", "ticket"),

  // oauth / web origins
  webUrl: env("WEB_URL", "http://localhost:3100").replace(/\/$/, ""),
  // honors CF-Connecting-IP / x-forwarded-for / x-forwarded-proto — only set
  // behind a real reverse proxy or Cloudflare (spoofable otherwise)
  trustedProxy: ["1", "true", "yes"].includes(
    env("TRUSTED_PROXY", "").toLowerCase(),
  ),

  // auth feature flags
  authSecretKey: env("AUTH_SECRET_KEY", ""),
  authDisablePassword: ["1", "true", "yes"].includes(
    env("AUTH_DISABLE_PASSWORD", "").toLowerCase(),
  ),
  authAccountLinking: env("AUTH_ACCOUNT_LINKING", "auto") as
    | "auto"
    | "login"
    | "disabled",
  authAllowedEmailDomains: env("AUTH_ALLOWED_EMAIL_DOMAINS", "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  // default OFF: on an internet-facing install auto-join is open membership
  authAutoJoinSingleWorkspace: ["1", "true", "yes"].includes(
    env("AUTH_AUTO_JOIN_SINGLE_WORKSPACE", "").toLowerCase(),
  ),
  // default OFF: only instance admins may create workspaces; 1 lets any
  // signed-in human do so (self-host teams that want self-serve orgs)
  allowWorkspaceCreate: ["1", "true", "yes"].includes(
    env("TALLYLINE_ALLOW_WORKSPACE_CREATE", "").toLowerCase(),
  ),

  // oauth providers — empty client id = provider absent
  githubClientId: env("GITHUB_CLIENT_ID", ""),
  githubClientSecret: env("GITHUB_CLIENT_SECRET", ""),
  googleClientId: env("GOOGLE_CLIENT_ID", ""),
  googleClientSecret: env("GOOGLE_CLIENT_SECRET", ""),
  // Sign in with Apple — Services ID (web) and/or iOS bundle audiences.
  // iOS SIWA (POST /v1/auth/apple) needs at least one of CLIENT_ID / BUNDLE_IDS.
  // Web OAuth also needs TEAM_ID + KEY_ID + PRIVATE_KEY (ES256 client_secret JWT).
  appleClientId: env("APPLE_CLIENT_ID", ""),
  appleBundleIds: env("APPLE_BUNDLE_IDS", "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  appleTeamId: env("APPLE_TEAM_ID", ""),
  appleKeyId: env("APPLE_KEY_ID", ""),
  applePrivateKey: env("APPLE_PRIVATE_KEY", "").replace(/\\n/g, "\n"),
  oidcIssuer: env("OIDC_ISSUER", ""),
  oidcClientId: env("OIDC_CLIENT_ID", ""),
  oidcClientSecret: env("OIDC_CLIENT_SECRET", ""),
  oidcDisplayName: env("OIDC_DISPLAY_NAME", ""),
  oidcScopes: env("OIDC_SCOPES", "email profile"),

  // auth — instance admins get provider settings + always-admin rights;
  // when unset, the bootstrap owner is the fallback admin (KTD10)
  authAdminEmails: env("AUTH_ADMIN_EMAILS", "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),

  // transactional mail (password reset, email verification, notices).
  // log = default: messages go to the server log and, outside production,
  // to the in-memory dev inbox. smtp = SMTP_URL (smtp:// with STARTTLS or
  // smtps://). cloudflare = Cloudflare Email Sending REST API.
  mailTransport: env("MAIL_TRANSPORT", "log").trim().toLowerCase(),
  mailFrom: env("MAIL_FROM", "Tallyline <no-reply@tallyline.invalid>"),
  smtpUrl: env("SMTP_URL", ""),
  cloudflareAccountId: env("CLOUDFLARE_ACCOUNT_ID", ""),
  cloudflareEmailApiToken: env("CLOUDFLARE_EMAIL_API_TOKEN", ""),
  // workspace soft-delete window before the purge job hard deletes
  workspacePurgeDays: Number(env("WORKSPACE_PURGE_DAYS", "7")),
  // hosted plans + limits (PLAN-059). Default OFF: self-host is
  // self_host_unlimited and no limit is ever enforced. BILLING=on reads
  // workspaces.plan and enforces the numbers in src/plans.ts.
  billing: ["1", "true", "yes", "on"].includes(env("BILLING", "").toLowerCase()),

  // LLM assist — entirely opt-in; empty key means every llm surface is off
  llmApiKey: env("TALLYLINE_LLM_API_KEY", ""),
  llmBaseUrl: env("TALLYLINE_LLM_BASE_URL", "https://openrouter.ai/api/v1"),
  // cheap-by-default per the spend ceiling; override for your budget
  llmModel: env("TALLYLINE_LLM_MODEL", DEFAULT_LLM_MODEL),
  // OpenRouter fallbacks appended after the primary model ("none" = off);
  // never sent to openai_compatible providers, which don't know `models`
  llmFallbacks: parseModelList(env("TALLYLINE_LLM_FALLBACKS", DEFAULT_LLM_FALLBACKS.join(","))),

  // Self observability — entirely opt-in; empty means zero telemetry / metrics disabled
  sentryDsn: env("SENTRY_DSN", ""),
  sentryEnvironment: env("SENTRY_ENVIRONMENT", process.env.NODE_ENV ?? "development"),
  sentryRelease: env("SENTRY_RELEASE", env("TALLYLINE_REVISION", "")),
  metricsBearerToken: env("METRICS_BEARER_TOKEN", ""),
} as const;
