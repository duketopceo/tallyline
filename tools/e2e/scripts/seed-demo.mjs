// Demo seeder: realistic workspace through the public API only.
//   E2E_API_PORT=4591 node tools/e2e/scripts/seed-demo.mjs
// 3 teams, 3 humans, 3 agents, ~120 issues over every state/priority, labels,
// cycles, a project with milestones, agent sessions with logs. Used for the
// UX scorecard screenshots and the landing page product shots. Idempotent on
// a fresh database only (bootstrap is one-shot).
const API = `http://localhost:${process.env.E2E_API_PORT ?? "4000"}`;
const PASSWORD = "demo-password-4242";
const OWNER = { email: "demo@tallyline.test", name: "Alex Rivera" };

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const weighted = (items) => {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rnd() * total;
  for (const [v, w] of items) {
    r -= w;
    if (r <= 0) return v;
  }
  return items[0][0];
};

async function call(method, path, { cookie, bearer, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // non-json
  }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return { data, headers: res.headers };
}

function sessionCookie(headers) {
  const raw = headers.getSetCookie?.() ?? [];
  const hit = raw.find((c) => c.startsWith("tly_session="));
  return hit ? hit.split(";")[0] : null;
}

const boot = await call("POST", "/v1/auth/bootstrap", {
  body: {
    workspaceSlug: "tally",
    workspaceName: "Tally",
    teamKey: "TLY",
    email: OWNER.email,
    name: OWNER.name,
    password: PASSWORD,
  },
});
let cookie = sessionCookie(boot.headers);
if (!cookie) {
  const login = await call("POST", "/v1/auth/login", {
    body: { email: OWNER.email, password: PASSWORD },
  });
  cookie = sessionCookie(login.headers);
}
const W = "/v1/workspaces/tally";
const h = { cookie };

for (const [key, name] of [
  ["PLT", "Platform"],
  ["WEB", "Web"],
]) {
  await call("POST", `${W}/teams`, { ...h, body: { key, name } });
}

// two more humans via the real invite flow
const humans = [{ ...OWNER }];
for (const [email, name] of [
  ["maya@tallyline.test", "Maya Okafor"],
  ["devon@tallyline.test", "Devon Reyes"],
]) {
  const inv = await call("POST", `${W}/invites`, { ...h, body: { email, role: "member" } });
  const token = inv.data.joinUrl.split("/join/")[1];
  await call("POST", "/v1/auth/accept-invite", { body: { token, name, password: PASSWORD } });
  humans.push({ email, name });
}
const members = (await call("GET", `${W}/members`, h)).data.members;
const userId = (email) => members.find((m) => m.email === email).userId;

// agents + keys
const agentDefs = [
  ["claude", "claude-code"],
  ["codex", "codex"],
  ["opencode", "opencode"],
];
const agents = [];
for (const [name, harness] of agentDefs) {
  const a = (await call("POST", `${W}/agents`, { ...h, body: { name, harness, capabilities: ["code", "review"] } })).data;
  const k = (await call("POST", `${W}/agents/${a.id}/keys`, { ...h, body: { name: "demo", scopes: ["read", "write"] } })).data;
  agents.push({ id: a.id, name, key: k.key });
}

const labelDefs = [
  ["bug", "#ef4444"],
  ["feature", "#3ea1f7"],
  ["infra", "#a78bfa"],
  ["docs", "#9ca3af"],
  ["agent-ux", "#10b981"],
  ["security", "#f59e0b"],
];
const labels = [];
for (const [name, color] of labelDefs) {
  labels.push((await call("POST", `${W}/labels`, { ...h, body: { name, color } })).data);
}

// cycles per team (active + upcoming + past)
const day = 86_400_000;
const now = Date.now();
const teams = ["TLY", "PLT", "WEB"];
const cycleIds = {};
for (const t of teams) {
  const past = (await call("POST", `${W}/cycles`, { ...h, body: { teamKey: t, name: "Foundations", startsAt: new Date(now - 28 * day).toISOString(), endsAt: new Date(now - 14 * day).toISOString() } })).data;
  const active = (await call("POST", `${W}/cycles`, { ...h, body: { teamKey: t, name: "Agent handoff", startsAt: new Date(now - 7 * day).toISOString(), endsAt: new Date(now + 7 * day).toISOString(), isActive: true } })).data;
  const next = (await call("POST", `${W}/cycles`, { ...h, body: { teamKey: t, startsAt: new Date(now + 7 * day).toISOString(), endsAt: new Date(now + 21 * day).toISOString() } })).data;
  cycleIds[t] = { past: past.id, active: active.id, next: next.id };
}

// project with milestones
const project = (await call("POST", `${W}/projects`, {
  ...h,
  body: {
    name: "Public beta",
    description: "Ship Tallyline to the first hundred teams: agents and humans on one board.",
    status: "started",
    startDate: new Date(now - 30 * day).toISOString(),
    targetDate: new Date(now + 45 * day).toISOString(),
  },
})).data;
for (const [title, offset, done] of [
  ["Agent keys and sessions", -10, true],
  ["GitHub two-way sync", 7, false],
  ["Review queue GA", 24, false],
  ["Public launch", 45, false],
]) {
  await call("POST", `${W}/projects/${project.id}/milestones`, { ...h, body: { title, targetDate: new Date(now + offset * day).toISOString(), done } });
}

const AREAS = ["Board", "Triage", "Review queue", "Command palette", "Insights", "Cycles", "Roadmap", "Webhooks", "MCP server", "CLI", "GitHub sync", "Slack intake", "Agent keys", "Session log", "Auth", "Search"];
const PROBLEMS = [
  "drops updates when two agents move one issue", "retries without jitter under load", "ignores the dark theme on small screens", "shows stale counts after a bulk edit",
  "loses focus after the first keystroke", "needs an undo for the last change", "reports the wrong actor in the activity log", "is slow past a few hundred issues",
];
// 16 x 8 distinct titles, deterministic order, so the demo never repeats a title
const TITLES = AREAS.flatMap((a) => PROBLEMS.map((p) => `${a}: ${p}`));
const order = [...TITLES.keys()].sort((x, y) => ((x * 37) % 128) - ((y * 37) % 128));
const STATES = [
  ["triage", 9], ["backlog", 32], ["todo", 18], ["in_progress", 16], ["in_review", 9], ["done", 26], ["canceled", 5], ["duplicate", 3],
];
const PRIOS = [["urgent", 6], ["high", 18], ["medium", 34], ["low", 20], ["none", 22]];
const PATH = {
  triage: [], backlog: ["backlog"], todo: ["backlog", "todo"], in_progress: ["backlog", "todo", "in_progress"],
  in_review: ["backlog", "todo", "in_progress", "in_review"], done: ["backlog", "todo", "in_progress", "in_review", "done"],
  canceled: ["backlog", "canceled"], duplicate: ["backlog", "duplicate"],
};

const created = [];
for (let i = 0; i < 120; i++) {
  const team = weighted([["TLY", 5], ["PLT", 3], ["WEB", 4]]);
  const state = weighted(STATES);
  const byAgent = rnd() < 0.3;
  const agent = byAgent ? pick(agents) : null;
  const title = TITLES[order[i]];
  const assignRoll = rnd();
  const assignee =
    state === "triage" ? null
    : assignRoll < 0.35 ? { assigneeType: "agent", assigneeId: pick(agents).id }
    : assignRoll < 0.8 ? { assigneeType: "human", assigneeId: userId(pick(humans).email) }
    : null;
  const description = rnd() < 0.7
    ? `Observed while dogfooding.\n\n- Expected: the board and the CLI agree.\n- Actual: they drift after a retry.\n\nSteps\n1. Open the issue\n2. Trigger the action\n3. Compare`
    : null;
  const body = {
    teamKey: team,
    title,
    ...(description ? { description } : {}),
    priority: weighted(PRIOS),
    state: state === "triage" ? "triage" : "backlog",
    ...(state !== "triage" && rnd() < 0.5 ? { cycleId: cycleIds[team][pick(["active", "active", "next", "past"])] } : {}),
    ...(rnd() < 0.2 ? { projectId: project.id } : {}),
    labelIds: labels.filter(() => rnd() < 0.22).map((l) => l.id).slice(0, 3),
    ...(assignee && !byAgent ? {} : {}),
  };
  // agent-filed issues use the agent key so provenance is genuine
  const issue = (await call("POST", `${W}/issues`, byAgent ? { bearer: agent.key, body } : { ...h, body })).data;
  created.push({ key: issue.key, state, assignee, agent, byAgent });
}

// walk each issue to its state, then assign (assignment to an agent dispatches)
for (const c of created) {
  for (const s of PATH[c.state].slice(1)) {
    await call("PATCH", `${W}/issues/${c.key}`, { ...h, body: { state: s } });
  }
  if (c.assignee) await call("PATCH", `${W}/issues/${c.key}`, { ...h, body: c.assignee });
}

// sessions: complete/log dispatches
const dispatches = (await call("GET", `${W}/dispatches`, h)).data.dispatches;
const LOG = [
  ["reading", "Read issue, linked PRs and CONTRIBUTING.md"],
  ["planning", "Plan: reproduce, patch retry path, add regression test"],
  ["implementing", "Edited services/outbound.ts, added jitter to backoff"],
  ["testing", "pnpm test --filter api: 214 passed"],
  ["pr", "Opened PR with the fix"],
];
let n = 0;
for (const d of dispatches) {
  const agent = agents.find((a) => a.id === d.agentId);
  const base = { bearer: agent.key };
  const depth = 1 + (n++ % 5);
  await call("POST", `${W}/dispatches/${d.id}/events`, { ...base, body: { events: LOG.slice(0, depth).map(([kind, message]) => ({ kind, message })) } });
  if (depth === 5) {
    await call("POST", `${W}/dispatches/${d.id}/report`, { ...base, body: { outcome: "completed", branch: `agent/${d.issueKey.toLowerCase()}`, prUrl: `https://github.com/tallyline/demo/pull/${100 + n}` } });
  } else if (depth === 3 && n % 3 === 0) {
    await call("POST", `${W}/dispatches/${d.id}/report`, { ...base, body: { outcome: "failed", reason: "tests failing after patch" } });
  }
}

// agents comment on a few in_progress issues
for (const c of created.filter((x) => x.agent && ["in_progress", "in_review"].includes(x.state)).slice(0, 8)) {
  await call("POST", `${W}/issues/${c.key}/comments`, { bearer: c.agent.key, body: { body: "Reproduced locally. The retry path never resets the attempt counter; patching and adding a regression test." } });
}
for (const c of created.slice(0, 6)) {
  await call("POST", `${W}/issues/${c.key}/comments`, { ...h, body: { body: "Thanks. Can you also check the CLI path?" } });
}

// Follow screen: a plan import, unit issues in mixed states, and agent runs
const PLAN_UNITS = [
  ["U1", "Export schema and fixtures", "Define the ledger export schema and ship fixtures.", "none"],
  ["U2", "CSV writer with streaming", "Write export rows as CSV without buffering the whole set.", "U1"],
  ["U3", "Reconciliation job", "Compare exported totals against the ledger nightly.", "U1"],
  ["U4", "Export endpoint and auth", "Expose the export over HTTP behind workspace auth.", "U2"],
  ["U5", "Retry and dead-letter queue", "Retry failed export rows and park the rest in a dead-letter queue.", "U2"],
  ["U6", "Admin export history view", "Show past exports and their status to admins.", "U4"],
];
const planMarkdown = [
  "# Ledger export and reconciliation",
  "",
  "## Implementation Units",
  "",
  ...PLAN_UNITS.flatMap(([id, title, goal, deps]) => [
    `### ${id}. ${title}`,
    "",
    `**Goal:** ${goal}`,
    "",
    `**Dependencies:** ${deps}.`,
    "",
    `**Verification:** pnpm test covers ${id}.`,
    "",
  ]),
].join("\n");
const planBody = {
  project: project.id,
  teamKey: "TLY",
  plan: {
    scope: "LEDGER",
    source: { repo: "acme-labs/harbor-ledger", path: "docs/plans/2026-01-02-001-feat-ledger-export-plan.md", sha: "3f9c2ab" },
    markdown: planMarkdown,
  },
};
const dry = (await call("POST", `${W}/import/plan`, { ...h, body: planBody })).data;
if (dry.mode !== "dry_run" || !dry.diffHash) throw new Error(`plan dry run unexpected: ${JSON.stringify(dry).slice(0, 200)}`);
const applied = (await call("POST", `${W}/import/plan`, { ...h, body: { ...planBody, mode: "apply", diffHash: dry.diffHash } })).data;
const unitKey = Object.fromEntries((applied.applied?.created ?? []).map((c) => [c.unitId, c.key]));
for (const [id] of PLAN_UNITS) {
  if (!unitKey[id]) throw new Error(`plan apply did not create ${id}: ${JSON.stringify(applied).slice(0, 200)}`);
}

const UNIT_STATE = { U1: "done", U2: "done", U3: "in_progress", U4: "in_review", U5: "in_progress" };
for (const [id, state] of Object.entries(UNIT_STATE)) {
  for (const s of PATH[state].slice(1)) {
    await call("PATCH", `${W}/issues/${unitKey[id]}`, { ...h, body: { state: s } });
  }
}

const agentByName = Object.fromEntries(agents.map((a) => [a.name, a]));
async function startRun(issueKey, agent) {
  await call("PATCH", `${W}/issues/${issueKey}`, { ...h, body: { assigneeType: "agent", assigneeId: agent.id } });
  const sessions = (await call("GET", `${W}/issues/${issueKey}/agent-sessions`, h)).data.sessions;
  const session = sessions.find((s) => s.agentId === agent.id);
  if (!session) throw new Error(`no agent session opened for ${issueKey}`);
  return session.id;
}
const activity = (sessionId, agent, content) =>
  call("POST", `${W}/agent-sessions/${sessionId}/activities`, { bearer: agent.key, body: { content } });
const linkPr = (sessionId, agent, n) =>
  call("PATCH", `${W}/agent-sessions/${sessionId}`, { bearer: agent.key, body: { pullRequests: [`https://github.com/acme-labs/harbor-ledger/pull/${n}`] } });

const claude = agentByName.claude;
const codex = agentByName.codex;
const opencode = agentByName.opencode;

// U5: waiting on a human answer
const s5 = await startRun(unitKey.U5, claude);
await activity(s5, claude, { type: "thought", body: "Reading the queue module and the existing retry helper." });
await activity(s5, claude, { type: "elicitation", body: "The dead-letter queue can keep failed rows for 7 or 30 days. Which retention should I use?" });

// U3: active, PR open
const s3 = await startRun(unitKey.U3, claude);
await activity(s3, claude, { type: "thought", body: "Scanning ledger totals and planning the nightly reconciliation query." });
await linkPr(s3, claude, 118);

// U4: complete
const s4 = await startRun(unitKey.U4, codex);
await activity(s4, codex, { type: "thought", body: "Adding the export route and wiring workspace auth." });
await activity(s4, codex, { type: "response", body: "Export endpoint is in place with auth checks and tests. Ready for review.", final: true });
await linkPr(s4, codex, 116);

// U2: errored
const s2 = await startRun(unitKey.U2, codex);
await activity(s2, codex, { type: "thought", body: "Streaming rows through a transform and checking back-pressure." });
await activity(s2, codex, { type: "error", body: "Stream test timed out: the writer never drained after the second batch." });
await linkPr(s2, codex, 112);

// a run outside any plan, left pending
const loose = (await call("POST", `${W}/issues`, { ...h, body: { teamKey: "TLY", title: "Rename export columns", priority: "low", state: "backlog", projectId: project.id } })).data;
await startRun(loose.key, opencode);

console.log(JSON.stringify({ issues: created.length, agents: agents.length, dispatches: dispatches.length, planUnits: PLAN_UNITS.length, followRuns: 5, login: OWNER.email, password: PASSWORD }));
