// Landing demo seeder: a small, deliberate workspace for product clips.
//   E2E_API_PORT=4100 node tools/e2e/scripts/seed-landing-demo.mjs
// Uses only the public API. Expects a fresh database.
const API = `http://localhost:${process.env.E2E_API_PORT ?? "4000"}`;
const PASSWORD = "demo-password-4242";
const OWNER = { email: "demo@tallyline.test", name: "Alex Rivera" };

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
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`);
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
    workspaceName: "Tallyline",
    teamKey: "TLY",
    email: OWNER.email,
    name: OWNER.name,
    password: PASSWORD,
  },
});
const cookie = sessionCookie(boot.headers);
if (!cookie) throw new Error("bootstrap did not return a session cookie");
const W = "/v1/workspaces/tally";
const h = { cookie };

const me = (await call("GET", "/v1/auth/me", h)).data;
const userId = me.userId;

const agentDefs = [
  ["claude", "claude-code"],
  ["codex", "codex"],
];
const agents = {};
for (const [name, harness] of agentDefs) {
  const agent = (
    await call("POST", `${W}/agents`, {
      ...h,
      body: { name, harness, capabilities: ["code", "review"] },
    })
  ).data;
  const key = (
    await call("POST", `${W}/agents/${agent.id}/keys`, {
      ...h,
      body: { name: "landing-demo", scopes: ["read", "write"] },
    })
  ).data;
  agents[name] = { id: agent.id, name, key: key.key };
}

const labelDefs = [
  ["product", "#d4a84f"],
  ["design", "#64b5f6"],
  ["infra", "#8b7cf6"],
  ["bug", "#e06c75"],
];
const labels = {};
for (const [name, color] of labelDefs) {
  labels[name] = (await call("POST", `${W}/labels`, { ...h, body: { name, color } })).data;
}

const day = 86_400_000;
const now = Date.now();
const cycle = (
  await call("POST", `${W}/cycles`, {
    ...h,
    body: {
      teamKey: "TLY",
      name: "Launch week",
      startsAt: new Date(now - 3 * day).toISOString(),
      endsAt: new Date(now + 4 * day).toISOString(),
      isActive: true,
    },
  })
).data;
const project = (
  await call("POST", `${W}/projects`, {
    ...h,
    body: {
      name: "Public beta",
      description: "Ship a calm, fast issue tracker for people and their agents.",
      status: "started",
      startDate: new Date(now - 21 * day).toISOString(),
      targetDate: new Date(now + 35 * day).toISOString(),
    },
  })
).data;

const issues = [
  {
    title: "Review queue: show the agent summary above Approve",
    description:
      "Reviewers should not have to open the issue to know what changed.\n\n- Lead with the agent's latest summary.\n- Keep the session timeline directly beneath it.\n- Leave Send back one keystroke away.",
    priority: "high",
    state: "backlog",
    labels: ["product"],
    project: true,
    cycle: true,
  },
  {
    title: "Keyboard peek panel for the issue list",
    description: "Pressing Space on a row opens a side peek without losing the current cursor.",
    priority: "high",
    state: "backlog",
    labels: ["product", "design"],
    project: true,
    cycle: true,
    assignee: { type: "human", id: userId },
    path: ["todo", "in_progress"],
  },
  {
    title: "GitHub two-way sync for issue states",
    description: "Closing a linked pull request should move its issue to review, not straight to done.",
    priority: "medium",
    state: "backlog",
    labels: ["infra"],
    project: true,
    assignee: { type: "human", id: userId },
    path: ["todo"],
  },
  {
    title: "Slack intake: create issues from thread replies",
    description: "Turning a reply into an issue should preserve the thread link and the reporter.",
    priority: "medium",
    state: "backlog",
    labels: ["infra"],
    project: true,
    reviewAgent: "codex",
  },
  {
    title: "Command palette: jump to any issue",
    description: "One shortcut should search issues, projects, and views without leaving the keyboard.",
    priority: "medium",
    state: "backlog",
    labels: ["design", "product"],
    path: ["todo"],
  },
  {
    title: "Triage: capture source and reporter on every issue",
    description: "Show where a request came from, so the team can route it without guessing.",
    priority: "medium",
    state: "triage",
    labels: ["product"],
  },
  {
    title: "Webhook retries need jitter",
    description: "Retries currently line up under load and amplify the spike. Add jitter and a cap.",
    priority: "urgent",
    state: "triage",
    labels: ["bug", "infra"],
    agentFiled: true,
  },
  {
    title: "Cycle burn-up on Insights",
    description: "Show completed points against the cycle line, including work finished by agents.",
    priority: "low",
    state: "backlog",
    labels: ["design"],
    project: true,
    cycle: true,
  },
  {
    title: "Export the current view as CSV",
    description: "Respect active filters and let people download exactly what they see.",
    priority: "low",
    state: "backlog",
    labels: ["product"],
    path: ["todo", "in_progress", "in_review", "done"],
  },
  {
    title: "Retry failed webhooks without duplicating events",
    description: "Idempotency keys should make retries safe for slow receivers.",
    priority: "medium",
    state: "backlog",
    labels: ["infra", "bug"],
    path: ["todo", "in_progress", "in_review", "done"],
  },
];

const created = {};
for (const item of issues) {
  const body = {
    teamKey: "TLY",
    title: item.title,
    description: item.description,
    priority: item.priority,
    state: item.state,
    labelIds: item.labels.map((name) => labels[name].id),
    ...(item.project ? { projectId: project.id } : {}),
    ...(item.cycle ? { cycleId: cycle.id } : {}),
  };
  const issue = (
    await call("POST", `${W}/issues`, item.agentFiled ? { bearer: agents.codex.key, body } : { ...h, body })
  ).data;
  created[item.title] = { key: issue.key, ...item };
}

for (const item of Object.values(created)) {
  for (const state of item.path ?? []) {
    await call("PATCH", `${W}/issues/${item.key}`, { ...h, body: { state } });
  }
  if (item.assignee) {
    await call("PATCH", `${W}/issues/${item.key}`, {
      ...h,
      body: { assigneeType: item.assignee.type, assigneeId: item.assignee.id },
    });
  }
}

async function submitForReview(item, agent, { summary, branch, prUrl, log, response }) {
  await call("PATCH", `${W}/issues/${item.key}`, {
    ...h,
    body: { assigneeType: "agent", assigneeId: agent.id },
  });
  const dispatches = (await call("GET", `${W}/dispatches`, h)).data.dispatches;
  const dispatch = dispatches.find((d) => d.issueKey === item.key && d.agentId === agent.id);
  if (!dispatch) throw new Error(`no dispatch opened for ${item.key}`);

  await call("POST", `${W}/dispatches/${dispatch.id}/events`, {
    bearer: agent.key,
    body: { events: log.map(([kind, message]) => ({ kind, message })) },
  });
  await call("POST", `${W}/dispatches/${dispatch.id}/report`, {
    bearer: agent.key,
    body: { outcome: "completed", branch, prUrl },
  });

  const sessions = (await call("GET", `${W}/issues/${item.key}/agent-sessions`, h)).data.sessions;
  const session = sessions.find((s) => s.agentId === agent.id);
  if (session) {
    const activity = (content) =>
      call("POST", `${W}/agent-sessions/${session.id}/activities`, {
        bearer: agent.key,
        body: { content },
      });
    await activity({ type: "thought", body: "Reading the current implementation and its tests." });
    await activity({ type: "thought", body: "Keeping the change small and covering the edge cases." });
    await activity({ type: "response", body: response, final: true });
    await call("PATCH", `${W}/agent-sessions/${session.id}`, {
      bearer: agent.key,
      body: { pullRequests: [prUrl] },
    });
  }

  await call("POST", `${W}/issues/${item.key}/comments`, {
    bearer: agent.key,
    body: { body: summary },
  });
  for (const state of ["todo", "in_progress", "in_review"]) {
    await call("PATCH", `${W}/issues/${item.key}`, { ...h, body: { state } });
  }
}

const review = created["Review queue: show the agent summary above Approve"];
await submitForReview(review, agents.claude, {
  branch: `agent/${review.key.toLowerCase()}-review-summary`,
  prUrl: "https://github.com/tallyline/demo/pull/184",
  log: [
    ["reading", "Read the review queue, issue detail, and approval flow"],
    ["planning", "Plan: lead with the latest agent summary, keep decisions visible"],
    ["implementing", "Updated the review panel and added summary states"],
    ["testing", "pnpm test --filter web: 214 passed"],
    ["pr", "Opened PR #184 with screenshots"],
  ],
  response: "Made the review summary the lead, kept the timeline below it, and added tests for missing reports. PR #184 is ready.",
  summary:
    "Implemented the review summary panel.\n\n- Lead with the latest agent report above the decisions.\n- Keep the session timeline collapsed beneath it.\n- Cover missing reports and long summaries with tests.\n\nTests: 214 passed. PR #184 is ready for review.",
});

const slack = created["Slack intake: create issues from thread replies"];
await submitForReview(slack, agents.codex, {
  branch: `agent/${slack.key.toLowerCase()}-slack-thread-intake`,
  prUrl: "https://github.com/tallyline/demo/pull/186",
  log: [
    ["reading", "Read the Slack adapter and thread metadata fixture"],
    ["planning", "Plan: store channel, thread timestamp, and reporter on intake"],
    ["implementing", "Added thread-reply intake and source links"],
    ["testing", "pnpm test --filter api: 186 passed"],
    ["pr", "Opened PR #186 with samples"],
  ],
  response: "Thread replies now create triage issues with the reporter and a link back to Slack. PR #186 is ready.",
  summary:
    "Added Slack thread-reply intake.\n\n- Preserve the reporter, channel, and thread timestamp.\n- Link the new triage issue back to the original message.\n- Add fixtures for threaded replies and bot messages.\n\nTests: 186 passed. PR #186 is ready for review.",
});

console.log(
  JSON.stringify({
    login: OWNER.email,
    password: PASSWORD,
    issues: Object.keys(created).length,
    reviewKey: review.key,
  }),
);
