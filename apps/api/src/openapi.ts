import { readFileSync } from "node:fs";
import { extraPaths } from "./openapi-extra.js";

const idempotencyHeader = {
  name: "Idempotency-Key",
  in: "header",
  required: false,
  description:
    "8-128 characters of letters, digits and . _ ~ : -. Same key and request returns the first stored response; same key with a different request is 422 IDEMPOTENCY_KEY_REUSED; a retry while the first is running is 409 IDEMPOTENCY_IN_PROGRESS.",
  schema: { type: "string" },
};

const ifMatchHeader = {
  name: "If-Match",
  in: "header",
  required: false,
  description:
    "Optimistic concurrency: the issue `version` you last read, as an integer (a quoted ETag form is accepted). If the issue has changed since, nothing is written and the response is 409 STALE_WRITE with the current issue. Omit it for no precondition (clients that predate this contract). Malformed is 400 BAD_IF_MATCH.",
  schema: { type: "string" },
};

const wsParam = {
  name: "ws",
  in: "path",
  required: true,
  schema: { type: "string" },
} as const;

const keyParam = {
  name: "key",
  in: "path",
  required: true,
  schema: { type: "string", pattern: "^[A-Z][A-Z0-9]*-\\d+$" },
} as const;

const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string" },
} as const;

// reporter handles and public intake keys are opaque capability tokens
const reportTokenParam = {
  name: "token",
  in: "path",
  required: true,
  schema: { type: "string", pattern: "^tlreport_" },
} as const;

const intakeKeyParam = {
  name: "key",
  in: "path",
  required: true,
  schema: { type: "string", pattern: "^tlintake_" },
} as const;

function jsonBody(schema: Record<string, unknown>) {
  return {
    required: true,
    content: { "application/json": { schema } },
  } as const;
}

const basePaths = {
    "/health": {
      get: {
        summary: "Liveness + dependency check (postgres)",
        responses: {
          "200": { description: "All dependencies healthy" },
          "503": { description: "One or more dependencies down" },
        },
      },
    },
    "/metrics": {
      get: {
        summary: "Prometheus text exposition metrics (protected by METRICS_BEARER_TOKEN; 404 when unset)",
        responses: {
          "200": { description: "Prometheus text format metrics" },
          "401": { description: "Missing or invalid bearer token" },
          "404": { description: "Metrics endpoint disabled (METRICS_BEARER_TOKEN unset)" },
        },
      },
    },
    "/v1/workspaces": {
      post: {
        summary:
          "Create workspace (cookie session only — delegated credentials rejected; creator becomes owner)",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["slug", "name"],
                properties: {
                  slug: { type: "string", pattern: "^[a-z0-9-]+$" },
                  name: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Workspace created" },
          "409": { description: "Slug taken" },
        },
      },
    },
    "/v1/workspaces/{ws}": {
      patch: {
        summary:
          "Update workspace settings (admin+) — name and allowedDomains (email-domain JIT allowlist); changing the slug is owner-only (409 SLUG_TAKEN). Every update writes a workspace_updated event.",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            name: { type: "string" },
            slug: { type: "string", pattern: "^[a-z0-9-]+$", minLength: 2, maxLength: 48 },
            allowedDomains: { type: "array", items: { type: "string" } },
          },
        }),
        responses: { "200": { description: "Updated workspace" }, "409": { description: "SLUG_TAKEN" } },
      },
    },
    "/v1/workspaces/{ws}/teams": {
      get: {
        summary: "List teams in workspace",
        parameters: [wsParam],
        responses: { "200": { description: "Teams" } },
      },
      post: {
        summary: "Create team",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["key", "name"],
          properties: {
            key: { type: "string", pattern: "^[A-Z][A-Z0-9]*$" },
            name: { type: "string" },
            rolloverBehavior: {
              type: "string",
              enum: ["next_cycle", "backlog"],
            },
          },
        }),
        responses: {
          "201": { description: "Team created" },
          "409": { description: "Team key exists" },
        },
      },
    },
    "/v1/workspaces/{ws}/teams/{id}": {
      patch: {
        summary:
          "Update team (name, rolloverBehavior, weekly cycle auto-schedule settings)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            name: { type: "string" },
            rolloverBehavior: {
              type: "string",
              enum: ["next_cycle", "backlog"],
            },
            cycleAutoEnabled: { type: "boolean" },
            cycleLengthDays: { type: "integer", minimum: 1, maximum: 28 },
            cycleStartWeekday: {
              type: "integer",
              minimum: 0,
              maximum: 6,
              description: "0 = Sunday",
            },
            cycleUpcomingCount: { type: "integer", minimum: 1, maximum: 6 },
            timezone: {
              type: ["string", "null"],
              description: "IANA zone for cycle boundaries; null = UTC",
            },
          },
        }),
        responses: { "200": { description: "Team" } },
      },
    },
    "/v1/workspaces/{ws}/issues": {
      get: {
        summary:
          "List issues — filters: state, priority, team, assignee, cycle, project, label, source, search; cursor pagination",
        parameters: [
          wsParam,
          { name: "state", in: "query", schema: { type: "string" } },
          { name: "priority", in: "query", schema: { type: "string" } },
          { name: "team", in: "query", schema: { type: "string" } },
          { name: "assignee", in: "query", schema: { type: "string" } },
          { name: "cycle", in: "query", schema: { type: "string" } },
          { name: "project", in: "query", schema: { type: "string" } },
          { name: "label", in: "query", schema: { type: "string" } },
          { name: "source", in: "query", schema: { type: "string" } },
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "cursor", in: "query", schema: { type: "string" } },
          {
            name: "updatedSince",
            in: "query",
            description:
              "Delta sync: issues changed at or after this ISO instant, oldest change first (inclusive; clients dedupe by id). Cursors from this mode only work in this mode.",
            schema: { type: "string", format: "date-time" },
          },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 50, maximum: 200 },
          },
        ],
        responses: {
          "200": {
            description: "Page of issues with nextCursor",
          },
          "400": { description: "Bad cursor or query" },
        },
      },
      post: {
        summary:
          "Create issue (mints TEAM-n key; lands in backlog or triage). Honors `Idempotency-Key`: a retry with the same key and body returns the first response (Idempotent-Replayed: true) instead of creating a second issue",
        parameters: [wsParam, idempotencyHeader],
        requestBody: jsonBody({
          type: "object",
          required: ["teamKey", "title"],
          properties: {
            teamKey: { type: "string" },
            title: { type: "string" },
            description: { type: "string" },
            priority: {
              type: "string",
              enum: ["none", "low", "medium", "high", "urgent"],
            },
            state: { type: "string", enum: ["triage", "backlog"] },
            source: {
              type: "string",
              enum: ["web", "github", "slack", "api", "voice"],
            },
            assigneeType: { type: "string", enum: ["human", "agent"] },
            assigneeId: { type: "string", format: "uuid" },
            delegateType: { type: ["string", "null"], enum: ["agent", null] },
            delegateId: { type: ["string", "null"], format: "uuid" },
            cycleId: { type: "string", format: "uuid" },
            projectId: { type: "string", format: "uuid" },
            parentId: { type: "string", format: "uuid" },
            labelIds: {
              type: "array",
              items: { type: "string", format: "uuid" },
            },
          },
        }),
        responses: { "201": { description: "Issue created" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}": {
      get: {
        summary: "Issue detail with children + labels",
        parameters: [wsParam, keyParam],
        responses: {
          "200": { description: "Issue; `version` is the integer to send back as `If-Match` on a write" },
          "404": { description: "Not found" },
        },
      },
      patch: {
        summary:
          "Update issue fields; `state` changes route through the lifecycle state machine (409 on illegal transition). Honors `Idempotency-Key` and `If-Match` (issue `version`)",
        parameters: [wsParam, keyParam, idempotencyHeader, ifMatchHeader],
        requestBody: jsonBody({
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: ["string", "null"] },
            state: {
              type: "string",
              enum: [
                "triage",
                "backlog",
                "todo",
                "in_progress",
                "in_review",
                "done",
                "canceled",
                "duplicate",
              ],
            },
            priority: {
              type: "string",
              enum: ["none", "low", "medium", "high", "urgent"],
            },
            estimate: { type: ["integer", "null"] },
            dueDate: { type: ["string", "null"], format: "date-time" },
            assigneeType: { type: ["string", "null"] },
            assigneeId: { type: ["string", "null"], format: "uuid" },
            delegateType: { type: ["string", "null"], enum: ["agent", null] },
            delegateId: { type: ["string", "null"], format: "uuid" },
            cycleId: { type: ["string", "null"], format: "uuid" },
            projectId: { type: ["string", "null"], format: "uuid" },
            parentId: { type: ["string", "null"], format: "uuid" },
            teamId: {
              type: "string",
              format: "uuid",
              description:
                "Move the issue to another team of the same workspace (a team of another workspace is 404). The issue gets a new key (TEAM-n from the target team's counter) and its old key keeps resolving as an alias. A cycle or team-scoped project of the old team is cleared. Moving to the current team is a no-op. Writes one `team_changed` event",
            },
            labelIds: {
              type: "array",
              maxItems: 10,
              items: { type: "string", format: "uuid" },
            },
          },
        }),
        responses: {
          "200": { description: "Updated issue. Every issue representation carries `url`, the web permalink built from the configured web origin" },
          "400": { description: "BAD_IF_MATCH: If-Match is not an integer version" },
          "409": {
            description:
              "Invalid state transition; REPO_OWNED (not a stale write, so do not re-read and retry with a new `If-Match`): the issue is mirrored from a repo plan file and the request would change its state, title, description or milestone; change the plan file in the repo instead. Values equal to the current ones are not edits. Labels, assignees, priority and comments stay editable, and the lock holds only while the repo is connected with sync enabled. Or STALE_WRITE: the issue changed since `If-Match`. STALE_WRITE body: {error:{code,message}, issue} where `issue` is the current server issue (same {error, payload} shape as STALE_DIFF). Replaying the same Idempotency-Key never produces STALE_WRITE; it returns the first stored response.",
            content: {
              "application/json": {
                schema: {
                  oneOf: [
                    {
                      type: "object",
                      required: ["error"],
                      properties: {
                        error: {
                          type: "object",
                          required: ["code", "message"],
                          properties: { code: { type: "string", enum: ["REPO_OWNED"] }, message: { type: "string" } },
                        },
                      },
                    },
                    {
                      type: "object",
                      required: ["error", "issue"],
                      properties: {
                        error: {
                          type: "object",
                          required: ["code", "message"],
                          properties: { code: { type: "string", enum: ["STALE_WRITE"] }, message: { type: "string" } },
                        },
                        issue: {
                          type: "object",
                          required: ["version"],
                          properties: { version: { type: "integer", minimum: 1 } },
                          additionalProperties: true,
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/comments": {
      get: {
        summary: "List comments on an issue",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Comments" } },
      },
      post: {
        summary: "Comment on an issue (writes a `commented` event). Honors `Idempotency-Key`",
        parameters: [wsParam, keyParam, idempotencyHeader],
        requestBody: jsonBody({
          type: "object",
          required: ["body"],
          properties: { body: { type: "string" } },
        }),
        responses: { "201": { description: "Comment created" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/summarize": {
      post: {
        summary:
          "LLM-generated issue summary (title + description + comments). Runs on the workspace AI provider (or the server's env provider) and counts against the monthly limit. 503 LLM_DISABLED when none is connected; 402 AI_CAP_REACHED when the limit is spent",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Summary text" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/breakdown-suggest": {
      post: {
        summary:
          "Propose up to 8 sub-issues {title, description} for a larger issue. Suggestions only: nothing is created until a person creates the ones they pick. Same provider, limit and errors as summarize",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "{subIssues: [{title, description}]}" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/pr-brief": {
      post: {
        summary:
          "Draft a pull-request description (Summary, Changes, Testing, Closes KEY) from the issue and its recent comments. Nothing is posted. Same provider, limit and errors as summarize",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "{brief}" } },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}/update-draft/polish": {
      post: {
        summary:
          "Reword the facts-only status-update draft as plain prose. Keys of done and blocked issues are kept or the call fails with 502 LLM_BAD_RESPONSE. An empty window returns the facts draft with no model call. Nothing is posted",
        parameters: [wsParam, idParam],
        responses: { "200": { description: "The update-draft fields with body replaced, plus factsBody and polished" } },
      },
    },
    "/v1/workspaces/{ws}/agent-sessions/{id}/answer-draft": {
      post: {
        summary:
          "Suggest a reply to the question an agent session is waiting on. People only (403 FORBIDDEN_AGENT for agent keys); 409 NO_OPEN_QUESTION when the session isn't awaiting input. Send the edited reply as a prompt activity",
        parameters: [wsParam, idParam],
        responses: { "200": { description: "{question, draft}" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/triage-suggest": {
      post: {
        summary:
          "LLM triage verdict — {action: accept|decline, reason}. Advisory only; does not transition the issue",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Triage suggestion" } },
      },
    },
    "/v1/workspaces/{ws}/issues/dup-check": {
      post: {
        summary:
          "Semantic duplicate detection — compares a title/description against open issues; also available as `?dupCheck=1` on issue create",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string" },
            description: { type: "string" },
          },
        }),
        responses: { "200": { description: "Possible duplicates" } },
      },
    },
    "/v1/workspaces/{ws}/llm/status": {
      get: {
        summary:
          "LLM assist status — {enabled, model}; the UI hides assist controls when disabled",
        parameters: [wsParam],
        responses: { "200": { description: "Status" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/slack-link": {
      get: {
        summary:
          "Slack mirror binding for this issue (channel + thread ts), or null",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Link or null" } },
      },
      delete: {
        summary:
          "Unlink the Slack thread — mirroring both directions stops cleanly",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Unlinked" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/events": {
      get: {
        summary: "Activity/audit feed for an issue (append-only)",
        parameters: [wsParam, keyParam],
        responses: { "200": { description: "Events" } },
      },
    },
    "/v1/workspaces/{ws}/notifications": {
      get: {
        summary:
          "List the signed-in member's notifications, newest first, cursor-paginated — human sessions only (agent keys get 403)",
        parameters: [wsParam],
        responses: { "200": { description: "Notifications + nextCursor" } },
      },
    },
    "/v1/workspaces/{ws}/notifications/unread-count": {
      get: {
        summary: "Unread notification count for the signed-in member",
        parameters: [wsParam],
        responses: { "200": { description: "{ count }" } },
      },
    },
    "/v1/workspaces/{ws}/notifications/{id}/read": {
      post: {
        summary: "Mark one notification read (404 if it isn't yours)",
        parameters: [wsParam, idParam],
        responses: {
          "200": { description: "Marked read" },
          "404": { description: "Not found / not yours" },
        },
      },
    },
    "/v1/workspaces/{ws}/notifications/read-all": {
      post: {
        summary: "Mark every unread notification read",
        parameters: [wsParam],
        responses: { "200": { description: "{ ok, count }" } },
      },
    },
    "/v1/workspaces/{ws}/issues/{key}/triage": {
      post: {
        summary:
          "Triage action — accept (→ backlog) or decline (→ canceled); 409 unless the issue is in triage",
        parameters: [wsParam, keyParam],
        requestBody: jsonBody({
          type: "object",
          required: ["action"],
          properties: {
            action: { type: "string", enum: ["accept", "decline"] },
          },
        }),
        responses: {
          "200": { description: "Issue transitioned" },
          "409": { description: "Issue not in triage" },
        },
      },
    },
    "/v1/workspaces/{ws}/intake": {
      post: {
        summary:
          "Automated intake — normalized error/bug/help/issue events (GlitchTip, GitHub, external reports). Dedupes by provider externalId, groups repeated fingerprints into occurrence bumps, lands issues in triage, and pre-ranks with the triage model when LLM is enabled. Never auto-transitions.",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["kind", "title"],
          properties: {
            kind: { type: "string", enum: ["error", "bug", "help", "issue"] },
            title: { type: "string" },
            body: { type: "string" },
            provider: { type: "string" },
            fingerprint: { type: "string" },
            externalId: { type: "string" },
            url: { type: "string" },
            severity: { type: "string", enum: ["fatal", "error", "warning", "info"] },
            occurredAt: { type: "string" },
            payload: { type: "object" },
          },
        }),
        responses: {
          "200": { description: "Deduped onto an existing issue or dropped as a duplicate delivery" },
          "201": { description: "Triage issue created" },
          "422": { description: "Workspace has no team to receive intake" },
        },
      },
    },
    "/v1/workspaces/{ws}/intake-credentials": {
      get: {
        summary:
          "List intake credentials for this workspace — label, key last4, last use and revocation only; never the key or its hash. Human session, member",
        parameters: [wsParam],
        responses: { "200": { description: "Intake credentials" } },
      },
      post: {
        summary:
          "Mint a per-project intake key `tlintake_*` — plaintext returned once, hash stored; human session, member",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["projectId", "label"],
          properties: {
            projectId: { type: "string", format: "uuid" },
            teamId: { type: "string", format: "uuid" },
            label: { type: "string" },
            reporterNotifyEmail: { type: "string", format: "email" },
          },
        }),
        responses: {
          "201": { description: "Credential minted, plaintext key included once" },
          "422": { description: "PROJECT_NOT_FOUND, TEAM_NOT_FOUND or BAD_LABEL" },
        },
      },
    },
    "/v1/workspaces/{ws}/intake-credentials/{id}": {
      delete: {
        summary:
          "Revoke an intake credential — idempotent, keeps the first revokedAt; another workspace's id is 404. Human session, member",
        parameters: [wsParam, idParam],
        responses: {
          "200": { description: "Revoked (or already revoked)" },
          "404": { description: "Credential not found in this workspace" },
        },
      },
    },
    "/v1/report/{token}": {
      get: {
        summary:
          "Public reporter view — the report's status and title plus its public replies only. The handle token is the whole credential: no session, no cookie. Unknown and expired tokens both answer the same 404 so the route never confirms a report exists. Opening a view stamps lastViewedAt.",
        parameters: [reportTokenParam],
        responses: {
          "200": { description: "Report status, title and public comments" },
          "404": { description: "REPORT_NOT_FOUND — unknown or expired handle" },
        },
      },
    },
    "/v1/report/{token}/unsubscribe": {
      get: {
        summary:
          "Stop follow-up email for a report handle. Idempotent, and the handle keeps working. Answers a plain HTML page because the link is opened from a mail client, not an app.",
        parameters: [reportTokenParam],
        responses: {
          "200": { description: "text/html confirmation page" },
          "404": { description: "REPORT_NOT_FOUND — unknown or expired handle" },
        },
      },
    },
    "/v1/intake/{key}": {
      post: {
        summary:
          "Public intake — file one report with a per-project `tlintake_*` key; no session. Dedupes by provider externalId and folds repeated fingerprints onto one issue, landing new issues in triage. Optionally mints a reporter handle, returned once, when the reporter leaves an email or asks for follow-up. Rate limited per key, not per IP.",
        parameters: [intakeKeyParam],
        requestBody: jsonBody({
          type: "object",
          required: ["kind", "title"],
          properties: {
            kind: { type: "string", enum: ["error", "bug", "help", "issue"] },
            title: { type: "string" },
            body: { type: "string" },
            provider: { type: "string" },
            fingerprint: { type: "string" },
            externalId: { type: "string" },
            url: { type: "string", format: "uri" },
            severity: { type: "string", enum: ["fatal", "error", "warning", "info"] },
            occurredAt: { type: "string" },
            payload: { type: "object" },
            reporter: {
              type: "object",
              properties: {
                email: { type: "string", format: "email" },
                name: { type: "string" },
                followUp: { type: "boolean" },
              },
            },
          },
        }),
        responses: {
          "201": { description: "Triage issue created (reporterToken when one was minted)" },
          "200": { description: "Deduped onto an existing issue or a replay of an accepted delivery" },
          "401": { description: "INTAKE_KEY_INVALID — unknown key" },
          "410": { description: "INTAKE_KEY_REVOKED" },
          "413": { description: "PAYLOAD_TOO_LARGE — body exceeds 128 KB" },
          "422": { description: "Workspace has no team to receive intake" },
          "429": { description: "Rate limited for this key" },
        },
      },
    },
    "/v1/workspaces/{ws}/support": {
      get: {
        summary:
          "Helpdesk list — intake-origin issues with kind, source app, reporter (and handleExpired when the follow-up link lapsed) and public-reply count; newest first, at most 500 rows with a truncated flag. Read-only, any workspace member credential.",
        parameters: [
          wsParam,
          { name: "kind", in: "query", required: false, schema: { type: "string", enum: ["error", "bug", "help", "issue"] } },
          { name: "project", in: "query", required: false, schema: { type: "string", format: "uuid" } },
        ],
        responses: { "200": { description: "Support issues and a truncated flag" } },
      },
    },
    "/v1/workspaces/{ws}/support/{key}/handle": {
      post: {
        summary:
          "Mint a fresh reporter handle for one intake report — the capability URL staff paste into a reply. The plaintext token is returned once and only its hash is stored. Human cookie session, member; agent credentials cannot mint reporter links.",
        parameters: [wsParam, keyParam],
        responses: {
          "200": { description: "url and expiresAt (30 days)" },
          "403": { description: "FORBIDDEN_AGENT or FORBIDDEN — an agent credential or a non-cookie session cannot mint reporter links" },
          "404": { description: "Issue is not an intake report" },
        },
      },
    },
    "/v1/workspaces/{ws}/agents": {
      get: {
        summary: "List registered agents",
        parameters: [wsParam],
        responses: { "200": { description: "Agents" } },
      },
      post: {
        summary: "Register an agent (human session only)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name", "harness"],
          properties: {
            name: { type: "string" },
            harness: { type: "string" },
            capabilities: { type: "array", items: { type: "string" } },
            skills: { type: "array", items: { type: "string" } },
          },
        }),
        responses: { "201": { description: "Agent registered" } },
      },
      patch: {
        summary: "Update an agent by body id (human session only)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["id"],
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            harness: { type: "string" },
            endpointUrl: { type: ["string", "null"] },
            capabilities: { type: "array", items: { type: "string" } },
            skills: { type: "array", items: { type: "string" } },
          },
        }),
        responses: {
          "200": { description: "Agent updated" },
          "404": { description: "Agent not found" },
        },
      },
    },
    "/v1/workspaces/{ws}/agents/{id}/keys/{keyId}": {
      delete: {
        summary:
          "Revoke an agent key; it is 401 on its next call (admin, human session only; agent credentials get 403 FORBIDDEN_AGENT)",
        parameters: [
          wsParam,
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "keyId", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          "200": { description: "Revoked" },
          "403": { description: "Not an admin human session" },
          "404": { description: "Key not found in this workspace" },
        },
      },
    },
    "/v1/workspaces/{ws}/agents/{id}/keys/{keyId}/rotate": {
      post: {
        summary:
          "Rotate an agent key: returns a replacement (plaintext shown once) and ends the old key now, or after graceSeconds (max 86400). Admin, human session only.",
        parameters: [
          wsParam,
          { name: "id", in: "path", required: true, schema: { type: "string" } },
          { name: "keyId", in: "path", required: true, schema: { type: "string" } },
        ],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  graceSeconds: { type: "integer", minimum: 0, maximum: 86400, default: 0 },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "New key { id, key, name, scopes, expiresAt, replacesKeyId, oldKeyValidUntil }" },
          "400": { description: "graceSeconds out of range" },
          "403": { description: "Not an admin human session" },
          "404": { description: "Key not found in this workspace, or already expired" },
          "409": { description: "Key is already in a rotation grace window" },
        },
      },
    },
    "/v1/workspaces/{ws}/agents/{id}/keys": {
      get: {
        summary: "List an agent's keys, redacted (human session only)",
        parameters: [wsParam],
        responses: { "200": { description: "Agent keys" } },
      },
      post: {
        summary:
          "Mint an agent key — plaintext returned once (human session only)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string" },
            scopes: {
              type: "array",
              items: { type: "string", enum: ["read", "write"] },
            },
            expiresInDays: { type: "number" },
          },
        }),
        responses: { "201": { description: "Agent key minted" } },
      },
    },
    "/v1/auth/token": {
      post: {
        summary:
          "Exchange a session cookie for a short-lived access JWT (15 min)",
        responses: {
          "200": { description: "access_token, token_type, expires_in" },
          "401": { description: "No/expired session" },
        },
      },
    },
    "/v1/whoami": {
      get: {
        summary:
          "Credential introspection — resolves the bearer credential to {type, id, name, scopes, workspaceId, workspaceSlug}; human responses include memberships[] and role for the bound workspace",
        responses: {
          "200": {
            description:
              "type: 'agent' for tly_agt_* keys, 'human' for sessions/PATs/JWTs",
          },
          "401": { description: "Unauthenticated" },
        },
      },
    },
    "/v1/auth/methods": {
      get: {
        summary:
          "Public auth discovery — {password: bool, providers: [{key,type,label}]}; the login page renders from this",
        responses: { "200": { description: "Available auth methods" } },
      },
    },
    "/v1/auth/device/code": {
      post: {
        summary:
          "RFC 8628 step 1 — a headless client (the CLI) asks for a device code and a short user code to show the human; unauthenticated, rate limited",
        requestBody: jsonBody({
          type: "object",
          properties: { clientName: { type: "string" } },
        }),
        responses: {
          "200": {
            description:
              "{device_code, user_code, verification_uri, verification_uri_complete, expires_in, interval}",
          },
          "429": { description: "Rate limited" },
        },
      },
    },
    "/v1/auth/device/token": {
      post: {
        summary:
          "RFC 8628 step 3 — poll with the device code. 200 returns a personal access token once; 400 returns authorization_pending, slow_down, access_denied or expired_token",
        requestBody: jsonBody({
          type: "object",
          required: ["deviceCode"],
          properties: { deviceCode: { type: "string" } },
        }),
        responses: {
          "200": { description: "{access_token, token_type: 'Bearer', scope}" },
          "400": { description: "{error, interval?}" },
        },
      },
    },
    "/v1/auth/oauth/{provider}/start": {
      get: {
        summary:
          "OAuth leg 1 — issues state cookies (PKCE, nonce, return_to, invite, login_nonce) and 302s to the provider authorize URL",
        parameters: [
          { name: "provider", in: "path", required: true, schema: { type: "string" } },
          { name: "return_to", in: "query", schema: { type: "string" } },
          { name: "invite", in: "query", schema: { type: "string" } },
          { name: "login_nonce", in: "query", schema: { type: "string" } },
        ],
        responses: { "302": { description: "Redirect to provider" } },
      },
    },
    "/v1/auth/oauth/{provider}/callback": {
      get: {
        summary:
          "OAuth leg 2 — provider redirect lands here; verifies state, exchanges code, resolves identity, mints a one-time code and redirects to the web origin's /api/auth/callback",
        parameters: [
          { name: "provider", in: "path", required: true, schema: { type: "string" } },
          { name: "code", in: "query", schema: { type: "string" } },
          { name: "state", in: "query", schema: { type: "string" } },
        ],
        responses: { "302": { description: "Redirect to web origin" } },
      },
      post: {
        summary:
          "OAuth leg 2 for form_post providers (Apple): the provider POSTs code and state cross-site; only those fields are forwarded as a 303 to the GET leg",
        parameters: [{ name: "provider", in: "path", required: true, schema: { type: "string" } }],
        responses: { "303": { description: "Redirect to the GET callback" } },
      },
    },
    "/v1/me/identities": {
      get: {
        summary:
          "Linked sign-in identities of the signed-in human: id, provider, email, relayEmail marker, linkedAt; plus hasPassword. Never the provider subject",
        responses: { "200": { description: "{hasPassword, identities[]}" }, "401": { description: "UNAUTHENTICATED" } },
      },
    },
    "/v1/me/identities/{id}": {
      delete: {
        summary: "Disconnect one linked identity. The last remaining sign-in method (password counts) is refused",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "{ok:true}" },
          "404": { description: "NOT_FOUND" },
          "409": { description: "LAST_SIGN_IN_METHOD" },
        },
      },
    },
    "/v1/auth/oauth/exchange": {
      post: {
        summary:
          "OAuth leg 3 — exchange a one-time code for a session. Dispatches on purpose: login claims and mints; pending-bootstrap returns context until a bootstrap payload arrives; pending-link returns link context (409) until /oauth/link completes",
        requestBody: jsonBody({
          type: "object",
          required: ["code"],
          properties: {
            code: { type: "string" },
            login_nonce: { type: "string" },
            bootstrap: {
              type: "object",
              properties: {
                workspaceSlug: { type: "string" },
                workspaceName: { type: "string" },
                teamKey: { type: "string" },
              },
            },
          },
        }),
        responses: {
          "200": { description: "purpose: login|pending-bootstrap (+session cookie on login)" },
          "409": { description: "purpose: pending-link + link context" },
          "410": { description: "code expired or already used" },
        },
      },
    },
    "/v1/auth/oauth/link": {
      post: {
        summary:
          "Complete a pending-link: prove control of the matched account (password when set, else live session) then write the auth_identities row. Never mints a session",
        requestBody: jsonBody({
          type: "object",
          required: ["code"],
          properties: {
            code: { type: "string" },
            password: { type: "string" },
          },
        }),
        responses: {
          "200": { description: "Linked" },
          "401": { description: "proof failed" },
          "410": { description: "code expired or already used" },
        },
      },
    },
    "/v1/auth/accept-invite": {
      post: {
        summary:
          "Accept an invite — resolves the caller from cookie session or PAT (never a body userId), enforces email binding; unauthenticated {name,password} claims create account+member+session on password-enabled installs",
        requestBody: jsonBody({
          type: "object",
          required: ["token"],
          properties: {
            token: { type: "string" },
            name: { type: "string" },
            password: { type: "string" },
          },
        }),
        responses: {
          "200": { description: "Joined (existing account)" },
          "201": { description: "Joined (new account, session minted)" },
          "403": { description: "invite email mismatch" },
          "410": { description: "invite expired/revoked/used" },
        },
      },
    },
    "/v1/auth/providers": {
      get: {
        summary: "List sign-in providers (instance admins; secrets masked, env-sourced rows marked)",
        responses: { "200": { description: "Providers" }, "403": { description: "not instance admin" } },
      },
      post: {
        summary: "Add a sign-in provider (instance admins; secret encrypted at rest)",
        requestBody: jsonBody({
          type: "object",
          required: ["key", "type", "label", "clientId", "clientSecret"],
          properties: {
            key: { type: "string" },
            type: { type: "string", enum: ["github", "google", "oidc"] },
            label: { type: "string" },
            clientId: { type: "string" },
            clientSecret: { type: "string" },
            issuer: { type: "string" },
            scopes: { type: "array", items: { type: "string" } },
          },
        }),
        responses: { "201": { description: "Provider created" }, "409": { description: "env-shadowed key" } },
      },
    },
    "/v1/auth/providers/{id}": {
      patch: {
        summary: "Update a provider (write-only clientSecret; env-shadowed rows reject)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Updated" } },
      },
      delete: {
        summary: "Delete a provider",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/v1/auth/providers/{id}/test": {
      post: {
        summary: "Connectivity probe — fetches the provider's authorize/discovery endpoint (egress-constrained)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "{ok, status}" }, "422": { description: "unreachable or not permitted" } },
      },
    },
    "/v1/workspaces/{ws}/members": {
      get: {
        summary: "List workspace members (any credential with workspace access — assignee resolution)",
        parameters: [wsParam],
        responses: { "200": { description: "members[]: {id,userId,name,email,role}" } },
      },
    },
    "/v1/workspaces/{ws}/members/{id}": {
      patch: {
        summary: "Change a member's role (admin+; owner rows and owner grants require owner; last owner protected)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["role"],
          properties: { role: { type: "string", enum: ["member", "admin", "owner"] } },
        }),
        responses: { "200": { description: "Updated" }, "409": { description: "last owner" } },
      },
      delete: {
        summary: "Remove a member (admin+; owner removal requires owner; last owner protected)",
        parameters: [wsParam],
        responses: { "200": { description: "Removed" }, "409": { description: "last owner" } },
      },
    },
    "/v1/workspaces/{ws}/invites": {
      get: {
        summary: "List pending invites (admin+)",
        parameters: [wsParam],
        responses: { "200": { description: "invites[]" } },
      },
      post: {
        summary: "Create an invite — opaque token hashed at rest, optional email binding + team, default 7d expiry; joinUrl built from WEB_URL",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            email: { type: "string" },
            role: { type: "string", enum: ["member", "admin"] },
            teamId: { type: "string" },
            expiresInDays: { type: "integer" },
          },
        }),
        responses: { "201": { description: "{id, joinUrl, expiresAt}" } },
      },
    },
    "/v1/workspaces/{ws}/invites/{id}": {
      delete: {
        summary: "Revoke a pending invite (admin+)",
        parameters: [wsParam],
        responses: { "200": { description: "Revoked" } },
      },
    },
    "/v1/auth/pair/redeem": {
      post: {
        summary:
          "Trade a one-time pairing code (scanned from a QR code) for a device credential: a 90-day `tly_pat_*` token plus the server and workspace to use. Unauthenticated, rate limited; every failure (wrong, expired, used) answers 400 INVALID_PAIRING_CODE",
        requestBody: jsonBody({
          type: "object",
          required: ["code", "deviceName"],
          properties: {
            code: { type: "string" },
            deviceName: { type: "string" },
            platform: { type: "string", enum: ["ios", "android", "other"] },
          },
        }),
        responses: {
          "200": { description: "{token, tokenType, expiresAt, scopes, deviceId, server, workspace}" },
          "400": { description: "INVALID_PAIRING_CODE" },
        },
      },
    },
    "/v1/auth/apple": {
      post: {
        summary:
          "Sign in with Apple (native): verify Apple's identity token (JWKS), resolve the user, mint a 90-day `tly_pat_*` device credential. Unauthenticated, rate limited. Requires APPLE_BUNDLE_IDS and/or APPLE_CLIENT_ID on the server.",
        requestBody: jsonBody({
          type: "object",
          required: ["identityToken", "rawNonce", "deviceName"],
          properties: {
            identityToken: { type: "string" },
            rawNonce: { type: "string" },
            deviceName: { type: "string" },
            platform: { type: "string", enum: ["ios", "android", "other"] },
            invite: { type: "string", description: "optional raw invite token" },
          },
        }),
        responses: {
          "200": { description: "{token, tokenType, expiresAt, scopes, deviceId, server, workspace}" },
          "401": { description: "INVALID_APPLE_TOKEN" },
          "403": { description: "identity resolve denied (e.g. INVITE_REQUIRED)" },
          "409": { description: "BOOTSTRAP_REQUIRED or LINK_REQUIRED" },
          "503": { description: "APPLE_NOT_CONFIGURED" },
        },
      },
    },
    "/v1/workspaces/{ws}/devices": {
      get: {
        summary: "List your paired devices (human session only)",
        parameters: [wsParam],
        responses: { "200": { description: "{devices: [{id, name, platform, pairedAt, lastUsedAt, expiresAt, expired, current}]}" } },
      },
    },
    "/v1/workspaces/{ws}/devices/pairing": {
      post: {
        summary:
          "Mint a five-minute, single-use pairing code and its `tallyline://pair` URL for a QR code (human session, verified email, any member)",
        parameters: [wsParam],
        responses: {
          "201": { description: "{code, expiresAt, expiresIn, pairingUrl}" },
          "429": { description: "Too many unused codes, or minting too fast" },
        },
      },
    },
    "/v1/workspaces/{ws}/devices/current": {
      delete: {
        summary: "A paired device signs itself out (its credential is deleted)",
        parameters: [wsParam],
        responses: { "200": { description: "Signed out" }, "404": { description: "This credential isn't a paired device" } },
      },
    },
    "/v1/workspaces/{ws}/devices/current/rotate": {
      post: {
        summary:
          "A paired device swaps its credential for a fresh 90-day one; the old one works for ten more minutes so a lost response can't lock the phone out",
        parameters: [wsParam],
        responses: { "200": { description: "{token, tokenType, expiresAt, scopes}" }, "404": { description: "Not a paired device" } },
      },
    },
    "/v1/workspaces/{ws}/devices/current/push": {
      put: {
        summary:
          "A paired device hands over the sealed handle the push relay gave it. The handle is opaque to the server; pings carry only the kind and the unread count",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["handle", "environment"],
          properties: {
            handle: { type: "string", description: "starts with h1., from the relay's POST /v1/handles" },
            environment: { type: "string", enum: ["sandbox", "production"] },
          },
        }),
        responses: {
          "200": { description: "{ok, deviceId}" },
          "404": { description: "Not a paired device" },
          "409": { description: "PUSH_OFF: no relay is configured on this server" },
        },
      },
      delete: {
        summary: "A paired device turns its own push off (forgets its relay handle)",
        parameters: [wsParam],
        responses: { "200": { description: "{ok}" }, "404": { description: "Not a paired device" } },
      },
    },
    "/v1/workspaces/{ws}/push/config": {
      get: {
        summary:
          "Whether push is on, the relay address and this server's public Ed25519 key (the app binds its relay handle to it); people only",
        parameters: [wsParam],
        responses: { "200": { description: "{enabled, relayUrl|null, serverKey|null, kinds, canTest}" } },
      },
    },
    "/v1/workspaces/{ws}/push/test": {
      post: {
        summary:
          "A paired device asks the server to send it one test ping through the push relay; the app shows its test row only when push/config says canTest",
        parameters: [wsParam],
        responses: {
          "200": { description: "{ok}" },
          "404": { description: "Not a paired device" },
          "409": { description: "PUSH_OFF (no relay) or NO_HANDLE (this phone has not registered for push)" },
          "502": { description: "RELAY_FAILED: the relay did not accept the ping; retry" },
        },
      },
    },
    "/v1/workspaces/{ws}/push/preferences": {
      get: {
        summary: "Your push choices in this workspace: kinds turned off and quiet hours",
        parameters: [wsParam],
        responses: { "200": { description: "{disabledKinds, quietStart, quietEnd, tz}" } },
      },
      put: {
        summary: "Set your push choices. Quiet hours are minutes after local midnight in tz and may wrap midnight",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["disabledKinds", "quietStart", "quietEnd", "tz"],
          properties: {
            disabledKinds: { type: "array", items: { type: "string", enum: ["assigned", "mention", "review_pending", "dispatch_failed"] } },
            quietStart: { type: ["integer", "null"], minimum: 0, maximum: 1439 },
            quietEnd: { type: ["integer", "null"], minimum: 0, maximum: 1439 },
            tz: { type: ["string", "null"], description: "IANA time zone, required with quiet hours" },
          },
        }),
        responses: { "200": { description: "{disabledKinds, quietStart, quietEnd, tz}" }, "400": { description: "Invalid choices" } },
      },
    },
    "/v1/workspaces/{ws}/devices/{id}": {
      delete: {
        summary: "Revoke one of your devices: its credential stops working on the next call (human session only)",
        parameters: [wsParam, idParam],
        responses: { "200": { description: "Revoked" }, "404": { description: "Not your device" } },
      },
    },
    "/v1/workspaces/{ws}/system/status": {
      get: {
        summary:
          "Install health in one call for the first-run checklist: database, last backup age, sign-in methods, AI provider, email, public addresses and workspace counts. Yes/no state and public addresses only, never a secret; admin",
        parameters: [wsParam],
        responses: { "200": { description: "{version, revision, checkedAt, database, backup, signIn, ai, email, publicUrl, workspace}" } },
      },
    },
    "/v1/workspaces/{ws}/ai/provider": {
      get: {
        summary:
          "The workspace's AI provider (or the server-wide one set by environment) and this month's spend; never returns the API key; admin",
        parameters: [wsParam],
        responses: { "200": { description: "{provider|null, defaultMonthlyCapCents, usage}" } },
      },
      put: {
        summary:
          "Connect or change the AI provider: OpenRouter or any OpenAI-compatible endpoint. The key is sealed at rest; omit apiKey to keep it, send \"\" to remove it; admin",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["kind", "label", "model"],
          properties: {
            kind: { type: "string", enum: ["openrouter", "openai_compatible"] },
            label: { type: "string" },
            baseUrl: { type: "string", description: "required for openai_compatible; https and public unless the server allows private networks" },
            model: { type: "string" },
            apiKey: { type: "string" },
            monthlyCapCents: { type: ["integer", "null"], description: "monthly spend ceiling in cents; null = none; default 1000 on first connect" },
          },
        }),
        responses: {
          "200": { description: "The saved provider view" },
          "422": { description: "Bad address, missing key or limit out of range" },
          "503": { description: "Server has no AUTH_SECRET_KEY to seal keys with" },
        },
      },
      delete: {
        summary: "Disconnect the workspace's own provider; admin",
        parameters: [wsParam],
        responses: { "200": { description: "Disconnected" }, "404": { description: "No provider of its own" } },
      },
    },
    "/v1/workspaces/{ws}/ai/openrouter/start": {
      post: {
        summary:
          "Start connecting OpenRouter with PKCE. Returns the OpenRouter sign-in URL and a sealed state that only finishes for the same person and workspace within 10 minutes. headless mode leaves the callback out, for a pasted code (the CLI); admin, signed-in person only",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            mode: { type: "string", enum: ["redirect", "headless"], description: "default redirect (back to /settings/ai/openrouter)" },
            model: { type: "string", description: "default nvidia/nemotron-3.5-lightning (OpenRouter falls back to google/gemma-4-26b-a4b-it, then deepseek/deepseek-v4-flash)" },
            monthlyCapCents: { type: "integer", description: "monthly spend ceiling in cents; default 1000" },
          },
        }),
        responses: {
          "200": { description: "{authUrl, state, expiresAt}" },
          "503": { description: "Server has no AUTH_SECRET_KEY to seal keys with" },
        },
      },
    },
    "/v1/workspaces/{ws}/ai/openrouter/complete": {
      post: {
        summary:
          "Finish connecting OpenRouter: trade the one-time code for a key (kept sealed, never returned) and save it as the workspace provider; admin, signed-in person only",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["code", "state"],
          properties: { code: { type: "string" }, state: { type: "string" } },
        }),
        responses: {
          "200": { description: "{provider}: the saved provider view" },
          "400": { description: "CONNECT_STATE_INVALID or CONNECT_CODE_REJECTED" },
          "410": { description: "CONNECT_EXPIRED: start again" },
          "502": { description: "OpenRouter could not be reached or answered with an error" },
        },
      },
    },
    "/v1/workspaces/{ws}/ai/provider/test": {
      post: {
        summary:
          "Make one tiny real call through the provider and say what happened ({ok, message}); counted in the usage ledger; admin; rate limited",
        parameters: [wsParam],
        responses: { "200": { description: "{ok, model?, code?, message?, ms}" } },
      },
    },
    "/v1/workspaces/{ws}/ai/usage": {
      get: {
        summary: "This month's AI spend and the most recent calls; admin",
        parameters: [wsParam],
        responses: { "200": { description: "Usage" } },
      },
    },
    "/v1/workspaces/{ws}/tokens": {
      get: {
        summary: "List your personal access tokens (human session only)",
        parameters: [wsParam],
        responses: { "200": { description: "Tokens" } },
      },
      post: {
        summary:
          "Mint a personal access token `tly_pat_*` — plaintext returned once (human session only)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string" },
            scopes: {
              type: "array",
              items: { type: "string", enum: ["read", "write"] },
            },
            expiresAt: { type: "string", format: "date-time" },
          },
        }),
        responses: { "201": { description: "Token minted" } },
      },
    },
    "/v1/workspaces/{ws}/device/{userCode}": {
      get: {
        summary:
          "RFC 8628 step 2 — what is asking to sign in (client name, requesting IP, expiry) for a user code; admin, human session only",
        parameters: [wsParam, { name: "userCode", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Pending request" }, "404": { description: "Invalid, expired or already decided code" } },
      },
      post: {
        summary:
          "Approve or deny a device sign-in for this workspace; approval lets the waiting client mint one personal access token (90 days); admin, human session only",
        parameters: [wsParam, { name: "userCode", in: "path", required: true, schema: { type: "string" } }],
        requestBody: jsonBody({
          type: "object",
          required: ["decision"],
          properties: {
            decision: { type: "string", enum: ["approve", "deny"] },
            scopes: { type: "array", items: { type: "string", enum: ["read", "write"] } },
          },
        }),
        responses: { "200": { description: "Decision recorded" }, "404": { description: "Invalid, expired or already decided code" } },
      },
    },
    "/v1/workspaces/{ws}/tokens/{id}": {
      delete: {
        summary: "Revoke a personal access token",
        parameters: [wsParam],
        responses: { "200": { description: "Revoked" } },
      },
    },
    "/v1/workspaces/{ws}/projects": {
      get: {
        summary: "List projects",
        parameters: [wsParam],
        responses: { "200": { description: "Projects" } },
      },
      post: {
        summary: "Create project",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string" },
            description: { type: "string" },
            status: {
              type: "string",
              enum: [
                "backlog",
                "planned",
                "started",
                "paused",
                "completed",
                "canceled",
              ],
            },
            teamKey: { type: "string" },
            iconUrl: {
              type: "string",
              description:
                "Public https logo URL; auto-filled from a bound GitHub repo owner avatar when unset",
            },
            startDate: { type: "string", format: "date-time" },
            targetDate: { type: "string", format: "date-time" },
          },
        }),
        responses: {
          "201": { description: "Project created" },
          "400": { description: "targetDate before startDate" },
        },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}": {
      patch: {
        summary:
          "Update project (name, description, status, startDate, targetDate — merged window validated)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            name: { type: "string" },
            description: { type: ["string", "null"] },
            iconUrl: { type: ["string", "null"], description: "Public https logo URL; null clears" },
            status: {
              type: "string",
              enum: [
                "backlog",
                "planned",
                "started",
                "paused",
                "completed",
                "canceled",
              ],
            },
            startDate: { type: ["string", "null"], format: "date-time" },
            targetDate: { type: ["string", "null"], format: "date-time" },
          },
        }),
        responses: {
          "200": { description: "Project" },
          "422": { description: "Inverted start/target window" },
        },
      },
      delete: {
        summary:
          "Delete project — its issues are unassigned, milestones cascade",
        parameters: [wsParam],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/v1/workspaces/{ws}/milestones": {
      get: {
        summary:
          "List every project milestone in the workspace (roadmap pulls this once)",
        parameters: [wsParam],
        responses: { "200": { description: "Milestones" } },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}/milestones": {
      get: {
        summary: "List a project's milestones (sortOrder, then createdAt)",
        parameters: [wsParam],
        responses: { "200": { description: "Milestones" } },
      },
      post: {
        summary:
          "Create a milestone — title + optional targetDate (undated = checklist item), sortOrder, done",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["title"],
          properties: {
            title: { type: "string" },
            targetDate: { type: "string", format: "date-time" },
            sortOrder: { type: "number" },
            done: { type: "boolean" },
          },
        }),
        responses: { "201": { description: "Milestone created" } },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}/updates": {
      get: {
        summary: "List a project's status updates, newest first (limit 1-100, default 20)",
        parameters: [wsParam],
        responses: { "200": { description: "Updates" } },
      },
      post: {
        summary:
          "Post a status update — health (on_track, at_risk, off_track) and a body; author is the calling human or agent",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["health", "body"],
          properties: {
            health: { type: "string", enum: ["on_track", "at_risk", "off_track"] },
            body: { type: "string" },
          },
        }),
        responses: { "201": { description: "Update posted" } },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}/update-draft": {
      get: {
        summary:
          "Draft the next status update from the event log since the last one (done, opened, blocked, milestone progress, suggested health); nothing is saved",
        parameters: [wsParam],
        responses: { "200": { description: "Draft" } },
      },
    },
    "/v1/workspaces/{ws}/agent-inbox": {
      get: {
        summary:
          "The calling agent's inbox beyond assigned work: mentions (an @agent comment) and answered questions (a human reply on one of its sessions) newer than its ack mark, oldest first (limit 1-200, default 50). Agent keys only",
        parameters: [wsParam],
        responses: { "200": { description: "Items and the current ack mark" } },
      },
    },
    "/v1/workspaces/{ws}/agent-inbox/ack": {
      post: {
        summary:
          "Acknowledge inbox items up to `through` (ISO time, usually the last item's createdAt); the mark only moves forward. Agent keys only",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["through"],
          properties: { through: { type: "string", format: "date-time" } },
        }),
        responses: { "200": { description: "The new ack mark" } },
      },
    },
    "/v1/workspaces/{ws}/projects/{id}/milestones/{mid}": {
      patch: {
        summary: "Update a milestone (title, targetDate, sortOrder, done)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            title: { type: "string" },
            targetDate: { type: ["string", "null"], format: "date-time" },
            sortOrder: { type: "number" },
            done: { type: "boolean" },
          },
        }),
        responses: { "200": { description: "Milestone" } },
      },
      delete: {
        summary: "Delete a milestone",
        parameters: [wsParam],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/v1/workspaces/{ws}/cycles": {
      get: {
        summary:
          "List cycles — `?team=<key>` filter, `?active=true` for the team's flagged current cycle",
        parameters: [wsParam],
        responses: { "200": { description: "Cycles" } },
      },
      post: {
        summary:
          "Create cycle (auto-numbered per team; `isActive` demotes the team's previous active cycle)",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["teamKey", "startsAt", "endsAt"],
          properties: {
            teamKey: { type: "string" },
            name: { type: "string" },
            startsAt: { type: "string", format: "date-time" },
            endsAt: { type: "string", format: "date-time" },
            isActive: { type: "boolean" },
          },
        }),
        responses: { "201": { description: "Cycle created" } },
      },
    },
    "/v1/workspaces/{ws}/cycles/{id}": {
      get: {
        summary: "Fetch one cycle",
        parameters: [wsParam],
        responses: { "200": { description: "Cycle" } },
      },
      patch: {
        summary:
          "Update cycle (name, window, `isActive` — activating demotes the team's previous active cycle)",
        parameters: [wsParam],
        responses: { "200": { description: "Cycle" } },
      },
      delete: {
        summary: "Delete cycle (unassigns its issues first)",
        parameters: [wsParam],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/v1/workspaces/{ws}/cycles/{id}/complete": {
      post: {
        summary:
          "Complete a cycle — clears the active flag and rolls unfinished issues to the next cycle or the backlog per the team's rolloverBehavior",
        parameters: [wsParam],
        responses: { "200": { description: "Cycle + rollover summary" } },
      },
    },
    "/v1/workspaces/{ws}/views": {
      get: {
        summary: "List saved views (own + shared)",
        parameters: [wsParam],
        responses: { "200": { description: "Views" } },
      },
      post: {
        summary: "Create a saved view",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name", "filters"],
          properties: {
            name: { type: "string" },
            filters: { type: "object" },
            shared: { type: "boolean" },
          },
        }),
        responses: { "201": { description: "View created" } },
      },
    },
    "/v1/workspaces/{ws}/views/{id}": {
      patch: {
        summary: "Update view (owner only)",
        parameters: [wsParam],
        responses: { "200": { description: "View" } },
      },
      delete: {
        summary: "Delete view (owner only)",
        parameters: [wsParam],
        responses: { "200": { description: "Deleted" } },
      },
    },
    "/v1/workspaces/{ws}/insights": {
      get: {
        summary:
          "Workspace metrics computed from the event log — cycle time (avg/p50/p90 + weekly), burnup, per-cycle velocity, throughput split by actor (human/agent/system)",
        parameters: [wsParam],
        responses: { "200": { description: "Insights payload" } },
      },
    },
    "/v1/workspaces/{ws}/roadmap/summary": {
      get: {
        summary:
          "Roadmap at-a-glance — exact per-project and per-milestone issue counts (no row cap), issues moved to done since ?since=<ISO> (default 24h, max 31d), and a merge ticker folding GitHub PR merges (linked by branch key or a (KEY-123) in the PR title) with done moves",
        parameters: [
          wsParam,
          { name: "since", in: "query", schema: { type: "string", format: "date-time" } },
        ],
        responses: { "200": { description: "Roadmap summary payload" } },
      },
    },
    "/v1/workspaces/{ws}/events": {
      get: {
        summary:
          "Workspace activity feed — newest-first, cursor-paginated; each event is joined to its issue key/title and actor name",
        parameters: [
          wsParam,
          { name: "cursor", in: "query", schema: { type: "string" } },
          {
            name: "limit",
            in: "query",
            schema: { type: "integer", default: 50, maximum: 200 },
          },
        ],
        responses: {
          "200": { description: "Page of feed events with nextCursor" },
          "400": { description: "Bad cursor" },
        },
      },
    },
    "/v1/workspaces/{ws}/events/stream": {
      get: {
        summary:
          "Live workspace event stream (SSE, text/event-stream) — emits committed events ~1s cadence with heartbeat comments; resume via Last-Event-ID header or ?after=<eventId>",
        parameters: [
          wsParam,
          { name: "after", in: "query", schema: { type: "integer" } },
          { name: "Last-Event-ID", in: "header", schema: { type: "string" } },
        ],
        responses: {
          "200": { description: "text/event-stream" },
          "400": { description: "Bad resume cursor" },
          "401": { description: "Unauthenticated" },
        },
      },
    },
    "/v1/workspaces/{ws}/labels": {
      get: {
        summary: "List labels",
        parameters: [wsParam],
        responses: { "200": { description: "Labels" } },
      },
      post: {
        summary: "Create label",
        parameters: [wsParam],
        requestBody: jsonBody({
          type: "object",
          required: ["name", "color"],
          properties: {
            name: { type: "string" },
            color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
            teamKey: { type: "string" },
          },
        }),
        responses: { "201": { description: "Label created" } },
      },
    },
    "/v1/workspaces/{ws}/labels/{id}": {
      patch: {
        summary: "Update label name/color",
        parameters: [wsParam, idParam],
        requestBody: jsonBody({
          type: "object",
          properties: {
            name: { type: "string" },
            color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$" },
          },
        }),
        responses: {
          "200": { description: "Label updated" },
          "404": { description: "Not found" },
        },
      },
      delete: {
        summary: "Delete label (detaches from issues via cascade)",
        parameters: [wsParam, idParam],
        responses: {
          "200": { description: "Deleted" },
          "404": { description: "Not found" },
        },
      },
    },
} as const;

function packageVersion(): string {
  try {
    const raw = readFileSync(new URL("../package.json", import.meta.url), "utf8");
    return (JSON.parse(raw) as { version?: string }).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

// merge per path item so a path split across both files (same path, different
// methods) keeps every operation
function mergePaths(
  ...sources: Record<string, Record<string, unknown>>[]
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const src of sources) {
    for (const [path, item] of Object.entries(src)) {
      out[path] = { ...out[path], ...item };
    }
  }
  return out;
}

// Operations that can answer 402 PLAN_LIMIT when BILLING=on (PLAN-059).
// Never with BILLING=off, the self-host default.
const PLAN_LIMIT_OPS: [string, string][] = [
  ["/v1/workspaces", "post"],
  ["/v1/workspaces/{ws}/invites", "post"],
  ["/v1/auth/accept-invite", "post"],
  ["/v1/workspaces/{ws}/agents", "post"],
  ["/v1/workspaces/{ws}/agents/{id}/keys", "post"],
  ["/v1/workspaces/{ws}/issues/{key}", "patch"],
  ["/v1/workspaces/{ws}/issues/{key}/comments", "post"],
  ["/v1/workspaces/{ws}/issues/{key}/review", "post"],
];

const planLimitResponse = {
  description:
    "PLAN_LIMIT: the workspace's plan does not include one more seat, agent, agent key, agent run or workspace. Body: {error:{code,message,limit,plan,max,used}}. Only when BILLING=on",
};

function withPlanLimits(
  paths: Record<string, Record<string, unknown>>,
): Record<string, Record<string, unknown>> {
  for (const [path, method] of PLAN_LIMIT_OPS) {
    const op = paths[path]?.[method] as { responses?: Record<string, unknown> } | undefined;
    if (!op) throw new Error(`openapi: PLAN_LIMIT op ${method} ${path} not documented`);
    op.responses = { ...op.responses, "402": planLimitResponse };
  }
  return paths;
}

export const openApiDoc = {
  openapi: "3.1.0",
  info: {
    title: "Tallyline API",
    version: packageVersion(),
    description:
      "Self-hostable, agent-native issue tracker. All resources are workspace-scoped; issue keys are TEAM-n.",
  },
  servers: [
    { url: "https://api.tallyline.app", description: "Tallyline Cloud" },
    {
      url: "/",
      description: "Self-hosted — same origin that served this document",
    },
  ],
  paths: withPlanLimits(mergePaths(basePaths, extraPaths)),
};
