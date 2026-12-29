import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";
import { forceTheme, SAME_ORIGIN } from "./helpers";

// The Follow screen (Design v1 U8): the project landing page. Everything here runs on the seeded
// real-API stack; GitHub-backed panels (CI, versions) are forced with page.route, because the
// tests make no live GitHub calls (R31). Names, repos and hosts are invented.

const API = `http://localhost:${process.env.E2E_API_PORT ?? "4100"}`;
const REPO = "acme-labs/harbor-ledger";
const RUN = Date.now();
const QUESTION = "The dead-letter queue can keep failed rows for 7 or 30 days. Which retention should I use?";

interface Seed {
  projectId: string;
  projectName: string;
  ws: string;
  agent: { id: string; name: string; key: string };
  units: Record<string, string>;
  /** session id per unit id */
  sessions: Record<string, string>;
  prNumbers: number[];
}

function planMarkdown(titles: string[]): string {
  return [
    "# Ledger export and reconciliation",
    "",
    "## Implementation Units",
    "",
    ...titles.flatMap((t, i) => [`### U${i + 1}. ${t}`, "", `**Goal:** ${t}.`, "", "**Dependencies:** none.", "", `**Verification:** ${t} works.`, ""]),
  ].join("\n");
}

async function json<T>(res: { ok(): boolean; status(): number; text(): Promise<string>; json(): Promise<unknown> }, what: string): Promise<T> {
  expect(res.ok(), `${what}: ${res.status()} ${res.ok() ? "" : await res.text()}`).toBeTruthy();
  return (await res.json()) as T;
}

/** A project with a imported plan, one agent, and runs: U1 active with a PR, U2 waiting for input. */
async function seed(page: Page, tag: string, opts: { waiting?: boolean } = {}): Promise<Seed> {
  const me = await json<{ workspaceSlug: string }>(await page.request.get(`${API}/v1/auth/me`), "me");
  const ws = `${API}/v1/workspaces/${me.workspaceSlug}`;
  const projectName = `e2e follow ${tag} ${RUN}`;
  const project = await json<{ id: string }>(await page.request.post(`${ws}/projects`, { data: { name: projectName } }), "project");

  // titles carry the tag and run id: the importer treats a near-identical title as ambiguous
  const titles = ["Export schema and fixtures", "Retry and dead-letter queue", "Admin export history view"].map((t) => `${t} ${tag} ${RUN}`);
  const base = {
    project: project.id,
    teamKey: "E2E",
    plan: { scope: `F${Date.now().toString(36).toUpperCase().slice(-7)}`, source: { repo: REPO, path: `docs/plans/e2e-${tag}-${RUN}.md`, sha: "3f9c2ab" }, markdown: planMarkdown(titles) },
  };
  const dry = await json<{ diffHash: string }>(await page.request.post(`${ws}/import/plan`, { data: base }), "plan dry run");
  const applied = await json<{ applied: { created: { unitId: string; key: string }[] } }>(
    await page.request.post(`${ws}/import/plan`, { data: { ...base, mode: "apply", diffHash: dry.diffHash } }),
    "plan apply",
  );
  const units = Object.fromEntries(applied.applied.created.map((c) => [c.unitId, c.key]));

  const name = `claude-e2e-${tag}-${RUN}`;
  const agent = await json<{ id: string }>(await page.request.post(`${ws}/agents`, { data: { name, harness: "claude-code" } }), "agent");
  const key = await json<{ key: string }>(await page.request.post(`${ws}/agents/${agent.id}/keys`, { data: { name: "e2e", scopes: ["read", "write"] } }), "agent key");
  const bearer = { "content-type": "application/json", authorization: `Bearer ${key.key}` };

  const sessions: Record<string, string> = {};
  for (const unitId of opts.waiting === false ? ["U1"] : ["U1", "U2"]) {
    await json(await page.request.patch(`${ws}/issues/${units[unitId]!}`, { data: { assigneeType: "agent", assigneeId: agent.id } }), "assign");
    const list = await json<{ sessions: { id: string; agentId: string }[] }>(await page.request.get(`${ws}/issues/${units[unitId]!}/agent-sessions`), "sessions");
    sessions[unitId] = list.sessions.find((s) => s.agentId === agent.id)!.id;
    const thought = await fetch(`${ws}/agent-sessions/${sessions[unitId]}/activities`, { method: "POST", headers: bearer, body: JSON.stringify({ content: { type: "thought", body: `Reading ${units[unitId]!}` } }) });
    expect(thought.ok).toBeTruthy();
  }
  const prNumbers = [118];
  const pr = await fetch(`${ws}/agent-sessions/${sessions["U1"]}`, { method: "PATCH", headers: bearer, body: JSON.stringify({ pullRequests: [`https://github.com/${REPO}/pull/118`] }) });
  expect(pr.ok).toBeTruthy();
  if (opts.waiting !== false) {
    const ask = await fetch(`${ws}/agent-sessions/${sessions["U2"]}/activities`, { method: "POST", headers: bearer, body: JSON.stringify({ content: { type: "elicitation", body: QUESTION } }) });
    expect(ask.ok).toBeTruthy();
  }
  // the shell's reference data (agent names) is cached for 3s per session
  await new Promise((r) => setTimeout(r, 3_200));
  return { projectId: project.id, projectName, ws, agent: { id: agent.id, name, key: key.key }, units, sessions, prNumbers };
}

async function ask(seeded: Seed) {
  const res = await fetch(`${seeded.ws}/agent-sessions/${seeded.sessions["U1"]}/activities`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${seeded.agent.key}` },
    body: JSON.stringify({ content: { type: "elicitation", body: "Should the export include soft-deleted rows?" } }),
  });
  expect(res.ok).toBeTruthy();
}

/** The core read with a bound repo, so the CI and versions panels exist (the e2e project binds none). */
async function bindRepo(page: Page) {
  await page.route(/\/api\/projects\/[^/]+\/follow$/, async (route: Route) => {
    try {
      const res = await route.fetch();
      const body = (await res.json()) as { repos: unknown[] };
      await route.fulfill({ response: res, json: { ...body, repos: [{ repo: REPO, installationBound: true }] } });
    } catch (err) {
      // a page can close while the upstream fetch is in flight; the response has nowhere to go
      if (!(err instanceof Error && err.message.includes("Test ended"))) throw err;
    }
  });
}

const empty = { state: "ok", asOf: null, items: [], message: null };

async function open(page: Page, s: Seed, query = "") {
  await page.goto(`/projects/${s.projectId}${query}`);
  await page.waitForSelector("[data-qc-ready]", { timeout: 20_000 });
  // a Suspense reveal keeps its hidden streamed copy in the DOM for a moment: wait for the one live pane
  await expect(page.locator("[data-follow-detail-pane]")).toHaveCount(1);
}

const panel = (page: Page, id: string) => page.locator(`[data-follow-panel="${id}"]:visible`);

test.describe("desktop 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  let s: Seed;
  let quiet: Seed;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ storageState: "tests/.auth/session.json" });
    const page = await ctx.newPage();
    s = await seed(page, "main");
    quiet = await seed(page, "quiet", { waiting: false });
    await ctx.close();
  });

  test("lands on Follow: header, tabs, six panels, the pinned question and a detail pane that is never blank", async ({ page }) => {
    await bindRepo(page);
    await page.route(/\/follow\/ci$/, (r) => r.fulfill({ json: empty }));
    await page.route(/\/follow\/versions$/, (r) => r.fulfill({ json: empty }));
    await open(page, s);
    await expect(page.getByRole("heading", { name: s.projectName, level: 1 })).toBeVisible();
    const tabs = page.getByRole("navigation", { name: "Project" });
    await expect(tabs.getByRole("link")).toHaveText(["Follow", "Issues", "Board", "Roadmap", "Settings"]);
    await expect(tabs.getByRole("link", { name: "Follow" })).toHaveAttribute("aria-current", "page");
    await expect(tabs.getByRole("link", { name: "Issues" })).toHaveAttribute("href", `/issues?project=${s.projectId}`);
    for (const id of ["needs-input", "runs", "plans", "prs", "ci", "roadmap", "versions"]) await expect(panel(page, id)).toBeVisible();

    const needs = panel(page, "needs-input");
    await expect(needs).toContainText("Needs input");
    await expect(needs).toContainText(QUESTION);
    await expect(needs.getByRole("button", { name: "Answer", exact: true })).toBeVisible();
    // nothing selected: the detail pane shows the pinned run with its answer form
    const detail = page.locator("[data-follow-detail-pane]");
    await expect(detail.locator('[data-follow-detail="run"]')).toBeVisible();
    await expect(detail.getByRole("region", { name: "Answer the agent" })).toBeVisible();
    // runs appear in the Runs panel grouped by plan and unit, never twice
    await expect(panel(page, "runs")).toContainText("Ledger export and reconciliation");
    await expect(panel(page, "runs").locator('[data-follow-row^="run:"]')).toHaveCount(1);
    await expect(panel(page, "plans").locator('[data-follow-row^="unit:"]')).toHaveCount(3);
  });

  test("a project with no runs shows the project summary, never a blank pane", async ({ page }) => {
    const made = await page.request.post("/api/projects", { headers: SAME_ORIGIN, data: { name: `e2e follow empty ${RUN}` } });
    const { id } = (await made.json()) as { id: string };
    await page.goto(`/projects/${id}`);
    await page.waitForSelector("[data-qc-ready]", { timeout: 20_000 });
    await expect(page.locator('[data-follow-detail="summary"]')).toBeVisible();
    await expect(page.locator("[data-follow-detail-pane]")).toContainText("Project summary");
    await expect(panel(page, "runs")).toContainText("No agent runs on this project in the last 24 hours.");
    await expect(panel(page, "plans")).toContainText("No plan imported for this project.");
    await expect(panel(page, "prs")).toContainText("No pull requests linked to this project's runs.");
    await expect(panel(page, "roadmap")).toContainText("No milestones yet.");
  });

  test("AE6: a project with no bound repo shows one Bind a repo call to action and no CI or versions panels", async ({ page }) => {
    await open(page, quiet);
    await expect(panel(page, "bind-repo")).toHaveCount(1);
    await expect(panel(page, "bind-repo").getByRole("link", { name: "Bind a repo" })).toHaveAttribute("href", "/settings/integrations");
    await expect(page.locator('[data-follow-panel="ci"]')).toHaveCount(0);
    await expect(page.locator('[data-follow-panel="versions"]')).toHaveCount(0);
    // plans, runs and PRs still render
    await expect(panel(page, "plans").locator('[data-follow-row^="unit:"]')).toHaveCount(3);
    await expect(panel(page, "runs")).toContainText("claude-e2e-quiet");
    await expect(panel(page, "prs")).toContainText("#118");
  });

  test("AE1: a run that starts waiting for input is pinned within 2 s, announced once, and badges the sidebar", async ({ page }) => {
    await open(page, quiet);
    await expect(page.locator('[data-follow-panel="needs-input"]')).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "Primary" });
    await expect(nav.getByRole("link", { name: new RegExp(quiet.projectName) })).toBeVisible();
    // let the event stream attach before the agent speaks
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    const started = Date.now();
    await ask(quiet);
    await expect(panel(page, "needs-input")).toContainText("Should the export include soft-deleted rows?", { timeout: 2_500 });
    expect(Date.now() - started).toBeLessThan(2_500);
    await expect(page.locator("[data-follow-live]")).toContainText("needs input");
    await expect(page.locator("[data-follow-live]")).toContainText(quiet.units["U1"]!);
    // the project row in the sidebar gains its waiting badge, in words
    await expect(nav.getByRole("link", { name: new RegExp(quiet.projectName) })).toContainText("1 waiting", { timeout: 5_000 });
  });

  test("AE2: with checks: read missing every PR says so, and plans, runs and PRs are unaffected", async ({ page }) => {
    await bindRepo(page);
    await page.route(/\/follow\/versions$/, (r) => r.fulfill({ json: empty }));
    await page.route(/\/follow\/ci$/, (r) =>
      r.fulfill({ json: { state: "ok", asOf: null, message: null, items: [{ repo: REPO, number: 118, state: "unavailable", reason: "permission", asOf: null }] } }),
    );
    await open(page, s);
    const rows = panel(page, "prs").locator('[data-follow-row^="pr:"]');
    await expect(rows).toHaveCount(1);
    for (const row of await rows.all()) await expect(row).toContainText("CI unavailable — permission");
    await expect(panel(page, "runs")).not.toContainText("did not load");
    await expect(panel(page, "plans").locator('[data-follow-row^="unit:"]')).toHaveCount(3);
  });

  test("keyboard: j and k move focus, Enter opens the detail, Esc returns focus to the same row", async ({ page }) => {
    await open(page, s);
    const first = panel(page, "plans").locator('[data-follow-row^="unit:"]').first();
    await expect(first).toBeVisible();
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    // j walks across panels, skipping headers: the pinned Answer button, then the runs, then the units
    await page.keyboard.press("j");
    await expect(page.locator('[data-follow-row-panel="needs-input"]')).toBeFocused();
    await page.keyboard.press("j");
    const afterOne = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.followRowPanel);
    expect(afterOne).not.toBe("needs-input");
    await page.keyboard.press("k");
    await expect(page.locator('[data-follow-row-panel="needs-input"]')).toBeFocused();
    // ] jumps to the next panel's first row
    await page.keyboard.press("]");
    await expect(page.locator('[data-follow-row-panel="runs"]').first()).toBeFocused();
    await page.keyboard.press("]");
    await expect(page.locator('[data-follow-row-panel="plans"]').first()).toBeFocused();
    await page.keyboard.press("j");
    const row = page.locator('[data-follow-row-panel="plans"]').nth(1);
    await expect(row).toBeFocused();
    const key = await row.getAttribute("data-follow-row");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/[?&]sel=unit%3A/);
    await expect(page.locator('[data-follow-detail="unit"]')).toBeVisible();
    await expect(row.locator("xpath=..")).toHaveAttribute("aria-current", "true");
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/sel=/);
    await expect(page.locator(`[data-follow-row="${key}"]`)).toBeFocused();
    // Tab leaves one tab stop per panel: the row last focused in a panel is the one Tab reaches
    await expect(page.locator('[data-follow-row-panel="plans"][tabindex="0"]')).toHaveCount(1);
  });

  test("[ jumps to the previous panel on Follow and does not collapse the sidebar", async ({ page }) => {
    await open(page, s);
    await page.locator('[data-follow-row-panel="plans"]').first().focus();
    await page.keyboard.press("[");
    await expect(page.locator('[data-follow-row-panel="runs"]').first()).toBeFocused();
    await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();
  });

  test("deep links: ?sel= builds with URLSearchParams, ?run= is rewritten, a stale sel falls back with a note", async ({ page }) => {
    await open(page, s);
    const runId = s.sessions["U2"]!;
    await page.goto(`/projects/${s.projectId}?run=${runId}`);
    await expect(page.locator("[data-follow-detail-pane]")).toHaveCount(1);
    await expect(page).toHaveURL(new RegExp(`sel=run%3A${runId}`));
    await expect(page.locator('[data-follow-detail="run"]')).toBeVisible();
    // a PR link: the whole value is encoded, # is %23
    await open(page, s, `?sel=${encodeURIComponent(`pr:${REPO}#118`)}`);
    await expect(page.locator('[data-follow-detail="pr"]')).toBeVisible();
    await expect(page.locator("[data-follow-detail-pane]")).toContainText(`${REPO}#118`);
    // unit deep link
    const planPath = `docs/plans/e2e-main-${RUN}.md`;
    await open(page, s, `?sel=${encodeURIComponent(`unit:${encodeURIComponent(planPath)}:U2`)}`);
    await expect(page.locator('[data-follow-detail="unit"]')).toContainText("Retry and dead-letter queue");
    // unknown: the default detail plus a note, never an error page
    await open(page, s, `?sel=run%3Ano-such-run`);
    await expect(page.locator("[data-follow-note]")).toHaveText("That run is no longer on this project");
    await expect(page.locator('[data-follow-detail="run"]')).toBeVisible();
    await expect(page.getByRole("heading", { name: "Retry and dead-letter queue" })).toBeVisible();
  });

  test("answering from the detail pane sends the reply and the run leaves Needs input", async ({ page }) => {
    const mine = await seed(page, "answer");
    await open(page, mine);
    const detail = page.locator("[data-follow-detail-pane]");
    await page.getByRole("button", { name: "Answer", exact: true }).click();
    const box = detail.getByRole("textbox", { name: "Your answer" });
    await expect(box).toBeFocused();
    await box.fill("Keep failed rows for 30 days.");
    const sent = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/api/agent-sessions/${mine.sessions["U2"]}/activities`));
    await box.press("Control+Enter");
    expect((await sent).status()).toBe(201);
    await expect(page.locator('[data-follow-panel="needs-input"]')).toHaveCount(0);
    await expect(detail.getByText("Keep failed rows for 30 days.")).toBeVisible();
  });

  test("the BFF follow responses are never cached", async ({ page }) => {
    await open(page, s);
    for (const path of ["follow", "follow/ci", "follow/versions"]) {
      const res = await page.request.get(`/api/projects/${s.projectId}/${path}`);
      expect(res.headers()["cache-control"], path).toBe("no-store");
    }
  });

  test("each panel shows its skeleton while its route is slow, and its error with a Retry that refetches only that panel", async ({ page }) => {
    await bindRepo(page);
    await page.route(/\/follow\/ci$/, (r) => r.fulfill({ json: empty }));
    const hits = { core: 0, ci: 0, versions: 0 };
    let versionsFail = true;
    await page.route(/\/follow\/versions$/, async (r) => {
      hits.versions += 1;
      if (versionsFail) return r.fulfill({ status: 500, contentType: "application/json", json: { error: { message: "GitHub did not answer in time" } } });
      return r.fulfill({ json: { ...empty, items: [{ repo: REPO, tag: "v0.9.2", series: "v", publishedAt: null, notes: "Fixes a rounding error.", url: `https://github.com/${REPO}/releases/tag/v0.9.2` }] } });
    });
    page.on("request", (req) => {
      if (/\/follow$/.test(req.url())) hits.core += 1;
      if (/\/follow\/ci$/.test(req.url())) hits.ci += 1;
    });
    await open(page, s);
    const versions = panel(page, "versions");
    await expect(versions.locator('[data-sl-control="error-state"]')).toBeVisible();
    await expect(versions).toContainText("GitHub did not answer in time");
    await expect(panel(page, "runs")).not.toContainText("did not load");
    const before = { ...hits };
    versionsFail = false;
    await versions.getByRole("button", { name: "Retry" }).click();
    await expect(versions).toContainText("v0.9.2");
    expect(hits.versions).toBe(before.versions + 1);
    expect(hits.core).toBe(before.core);
    expect(hits.ci).toBe(before.ci);
  });

  test("a failed refetch keeps the rows and shows the stale banner with Retry; a dropped stream says Reconnecting", async ({ page }) => {
    await page.route(/\/api\/events\/stream/, (r) => r.abort());
    await open(page, s);
    await expect(page.getByText("Reconnecting", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
    const rows = panel(page, "plans").locator('[data-follow-row^="unit:"]');
    await expect(rows).toHaveCount(3);
    let fail = true;
    await page.route(/\/api\/projects\/[^/]+\/follow$/, (r) => (fail ? r.fulfill({ status: 500, contentType: "application/json", json: { error: { message: "database is busy" } } }) : r.fallback()));
    await page.getByRole("button", { name: "Refresh" }).click();
    const banner = page.getByRole("alert").filter({ hasText: "Couldn't refresh" });
    await expect(banner).toBeVisible();
    await expect(banner).toContainText("Showing data from");
    await expect(rows).toHaveCount(3);
    fail = false;
    await banner.getByRole("button", { name: "Retry" }).click();
    await expect(banner).toHaveCount(0);
    await expect(rows).toHaveCount(3);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`axe passes on the Follow screen in ${theme}`, async ({ page }) => {
      await bindRepo(page);
      await page.route(/\/follow\/ci$/, (r) => r.fulfill({ json: { state: "ok", asOf: null, message: null, items: [{ repo: REPO, number: 118, state: "failing", reason: null, asOf: null }] } }));
      await page.route(/\/follow\/versions$/, (r) =>
        r.fulfill({ json: { ...empty, items: [{ repo: REPO, tag: "v0.9.2", series: "v", publishedAt: "2026-01-02T10:00:00.000Z", notes: "Fixes a rounding error.", url: `https://github.com/${REPO}/releases/tag/v0.9.2` }] } }),
      );
      await open(page, s);
      await page.waitForLoadState("networkidle");
      await forceTheme(page, theme);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude("nextjs-portal").analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), `axe ${theme}`).toEqual([]);
    });
  }
});

test.describe("mobile 390", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  let s: Seed;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90_000);
    const ctx = await browser.newContext({ storageState: "tests/.auth/session.json" });
    const page = await ctx.newPage();
    s = await seed(page, "mobile");
    await ctx.close();
  });

  test("tapping a row pushes ?sel= as the detail, and Back returns to the list with that row focused", async ({ page }) => {
    await open(page, s);
    await expect(page.locator("[data-follow-detail-pane]")).toBeHidden();
    const row = panel(page, "plans").locator('[data-follow-row^="unit:"]').first();
    await row.scrollIntoViewIfNeeded();
    const key = await row.getAttribute("data-follow-row");
    await row.click();
    await expect(page).toHaveURL(/[?&]sel=unit%3A/);
    const detail = page.locator("[data-follow-detail-pane]");
    await expect(detail).toBeVisible();
    await expect(detail.locator('[data-follow-detail="unit"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goBack();
    await expect(page).not.toHaveURL(/sel=/);
    await expect(detail).toBeHidden();
    await expect(page.locator(`[data-follow-row="${key}"]`)).toBeFocused();
  });

  test("the sheet's own Back button closes it and keeps the list where it was", async ({ page }) => {
    await open(page, s);
    const row = panel(page, "runs").locator('[data-follow-row^="run:"]').first();
    await row.click();
    const detail = page.locator("[data-follow-detail-pane]");
    await expect(detail.locator('[data-follow-detail="run"]')).toBeVisible();
    await detail.getByRole("button", { name: "Back" }).click();
    await expect(detail).toBeHidden();
    await expect(row).toBeFocused();
  });
});
