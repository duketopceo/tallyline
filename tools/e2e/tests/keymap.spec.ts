import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SAME_ORIGIN } from "./helpers";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "4100"}`;
const RUN = Date.now();

const TITLE = `e2e keymap ${Date.now()}`;

test("@keyboard @a11y ? opens keymap overlay — grouped, searchable, axe-clean", async ({
  page,
}) => {
  await page.goto("/issues");
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });

  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("Navigate", { exact: true }),
  ).toBeVisible();

  // searchable: filtering to "review" leaves the g r binding
  await dialog.getByPlaceholder("filter bindings…").fill("review");
  await expect(dialog.getByText("review queue")).toBeVisible();
  await expect(dialog.getByText("move down")).not.toBeVisible();

  const results = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze();
  expect(
    results.violations,
    results.violations.map((v) => v.id).join(", "),
  ).toHaveLength(0);

  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
});

test(": opens command mode — :comment executes a real mutation", async ({
  page,
}) => {
  await page.goto("/issues");
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });

  // seed an issue via quick-create
  await page.keyboard.press("c");
  const qc = page.getByRole("dialog", { name: "Quick create issue" });
  await qc.getByPlaceholder("Issue title").fill(TITLE);
  await qc.getByRole("button", { name: "Create issue" }).click();
  await expect(qc).not.toBeVisible();

  // learn its key via triage list
  await page.goto("/triage");
  const row = page.getByRole("link", { name: new RegExp(TITLE) });
  await expect(row).toBeVisible();
  const key = (await row.textContent())?.match(/[A-Z0-9]+-\d+/)?.[0];
  expect(key).toBeTruthy();

  // `:` opens the palette straight into command mode. A keypress before the
  // palette's document listener is attached is silently dropped (the cold
  // dev server hydrates /triage late), so wait for the palette's own signal.
  await page.waitForSelector("[data-palette-ready]", { timeout: 15_000 });
  await page.keyboard.press(":");
  const palette = page.getByPlaceholder(
    "Search issues or run a command",
  );
  await expect(palette).toBeVisible();
  await expect(page.getByText(/commands: state done start/)).toBeVisible();

  await palette.fill(`:comment ${key} e2e was here`);
  await palette.press("Enter");
  await expect(page.getByText(`commented on ${key}`)).toBeVisible();
  await page.keyboard.press("Escape");

  // the comment landed on the issue detail
  await page.goto(`/issues/${key}`);
  await expect(
    page.getByRole("region", { name: "Activity" }).getByText("e2e was here"),
  ).toBeVisible();
});

async function waitForRows(page: Page, selector: string) {
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });
  const rows = page.locator(selector);
  await rows.first().waitFor({ state: "attached", timeout: 15_000 });
  expect(await rows.count()).toBeGreaterThanOrEqual(2);
  return rows;
}

async function workspace(page: Page) {
  const me = (await (await page.request.get(`${API}/v1/auth/me`)).json()) as {
    workspaceSlug: string;
    userId: string;
  };
  return { ws: `${API}/v1/workspaces/${me.workspaceSlug}`, userId: me.userId };
}

async function seedIssues(
  page: Page,
  tag: string,
  extra: Record<string, unknown> = {},
  n = 2,
) {
  const keys: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await page.request.post("/api/issues", {
      headers: SAME_ORIGIN,
      data: { title: `e2e keymap ${tag} ${RUN} ${i}`, state: "backlog", ...extra },
    });
    expect(r.ok(), await r.text()).toBeTruthy();
    keys.push(((await r.json()) as { key: string }).key);
  }
  return keys;
}

// Two agent-filed issues, each dispatched and moved to in_review by the agent
// itself. That fills /review (needs a dispatch) and /notifications (the
// review_pending row goes to staff, never to the acting human) at once.
async function seedReview(page: Page, tag: string) {
  const { ws } = await workspace(page);
  const agent = (await (
    await page.request.post(`${ws}/agents`, {
      data: { name: `e2e-keymap-${tag}-${RUN}`, harness: "claude-code" },
    })
  ).json()) as { id: string };
  const k = (await (
    await page.request.post(`${ws}/agents/${agent.id}/keys`, {
      data: { name: "e2e", scopes: ["read", "write"] },
    })
  ).json()) as { key: string };
  const bearer = {
    "content-type": "application/json",
    authorization: `Bearer ${k.key}`,
  };
  for (let i = 0; i < 2; i++) {
    const created = await fetch(`${ws}/issues`, {
      method: "POST",
      headers: bearer,
      body: JSON.stringify({ title: `e2e keymap ${tag} ${RUN} ${i}`, state: "backlog" }),
    });
    expect(created.ok).toBeTruthy();
    const { key } = (await created.json()) as { key: string };
    const assign = await page.request.patch(`${ws}/issues/${key}`, {
      data: { assigneeType: "agent", assigneeId: agent.id },
    });
    expect(assign.ok(), await assign.text()).toBeTruthy();
    for (const state of ["todo", "in_progress", "in_review"]) {
      const moved = await fetch(`${ws}/issues/${key}`, {
        method: "PATCH",
        headers: bearer,
        body: JSON.stringify({ state }),
      });
      expect(moved.ok, `${key} -> ${state}`).toBeTruthy();
    }
  }
  // the web app caches workspace reference data (agent names) for 3s per session
  await new Promise((r) => setTimeout(r, 3_200));
}

async function seedSupport(page: Page, tag: string) {
  const { ws } = await workspace(page);
  const project = (await (
    await page.request.post(`${ws}/projects`, { data: { name: `e2e keymap ${tag} ${RUN} project` } })
  ).json()) as { id: string };
  const minted = await page.request.post(`${ws}/intake-credentials`, {
    data: { projectId: project.id, label: `e2e keymap ${tag} ${RUN} app` },
  });
  expect(minted.ok(), await minted.text()).toBeTruthy();
  const { key } = (await minted.json()) as { key: string };
  for (let i = 0; i < 2; i++) {
    const filed = await page.request.post(`${API}/v1/intake/${encodeURIComponent(key)}`, {
      data: {
        kind: "bug",
        title: `e2e keymap ${tag} ${RUN} ${i}`,
        body: "keymap seed report",
        reporter: { email: `keymap-${RUN}-${i}@example.test` },
      },
    });
    expect(filed.status()).toBe(201);
  }
}

for (const route of ["/issues", "/my-issues", "/triage"]) {
  test(`@keyboard ${route}: j/k move the row cursor, Enter opens the issue`, async ({
    page,
  }) => {
    const extra: Record<string, unknown> = {};
    if (route === "/my-issues") {
      extra.assigneeType = "human";
      extra.assigneeId = (await workspace(page)).userId;
    }
    if (route === "/triage") extra.state = "triage";
    const keys = await seedIssues(page, route.slice(1), extra);
    if (route === "/my-issues") {
      // /my-issues lists active states only; create accepts triage/backlog
      const { ws } = await workspace(page);
      for (const key of keys) {
        const moved = await page.request.patch(`${ws}/issues/${key}`, { data: { state: "todo" } });
        expect(moved.ok(), await moved.text()).toBeTruthy();
      }
    }
    await page.goto(route);
    const rows = await waitForRows(page, "[data-issue-row]:visible");
    await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");

    await page.keyboard.press("j");
    await expect(rows.nth(1)).toHaveAttribute("data-cursor", "true");
    await page.keyboard.press("k");
    await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");

    const key = await rows.nth(0).getAttribute("data-key");
    expect(key).toBeTruthy();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/issues/${key}`));
  });
}

test("@keyboard /review: j/k move the row cursor, Enter opens the issue", async ({
  page,
}) => {
  await seedReview(page, "review");
  await page.goto("/review");
  const rows = await waitForRows(page, '[role="listitem"][data-index]');
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("j");
  await expect(rows.nth(1)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("k");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/issues\//);
});

test("@keyboard /activity: j/k move the row cursor, Enter opens the issue", async ({
  page,
}) => {
  await seedIssues(page, "activity");
  await page.goto("/activity");
  const rows = await waitForRows(page, "[data-index]");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("j");
  await expect(rows.nth(1)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("k");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/issues\//);
});

test("@keyboard /board: j/k move the card cursor within a column, Enter opens the issue", async ({
  page,
}) => {
  const keys = await seedIssues(page, "board");
  await page.goto("/board");
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });
  const backlog = page.getByRole("region", { name: /backlog column/i });
  const cards = backlog.locator("[data-board-card]");
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThanOrEqual(2);
  for (const k of keys) {
    await expect(backlog.locator(`[data-board-card="${k}"]`)).toBeVisible();
  }

  const cursor = page.locator('[data-board-card][data-cursor="true"]');
  await expect(cursor).toHaveCount(1);
  const first = await cursor.getAttribute("data-board-card");
  expect(first).toBeTruthy();

  await page.keyboard.press("j");
  await expect(cursor).toHaveCount(1);
  await expect(cursor).not.toHaveAttribute("data-board-card", first!);
  const second = await cursor.getAttribute("data-board-card");
  expect(second).toBeTruthy();

  await page.keyboard.press("k");
  await expect(cursor).toHaveAttribute("data-board-card", first!);

  await page.keyboard.press("j");
  await expect(cursor).toHaveAttribute("data-board-card", second!);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/issues/${second}$`));
});

test("@keyboard /notifications: j/k move the row cursor, Enter opens the issue", async ({
  page,
}) => {
  await seedReview(page, "notifications");
  await page.goto("/notifications");
  const rows = await waitForRows(page, "li[data-index]");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("j");
  await expect(rows.nth(1)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("k");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/issues\//);
});

test("@keyboard /support: j/k move the row cursor, Enter opens the issue", async ({
  page,
}) => {
  await seedSupport(page, "support");
  await page.goto("/support");
  const rows = await waitForRows(page, '[role="listitem"][data-index]');
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("j");
  await expect(rows.nth(1)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("k");
  await expect(rows.nth(0)).toHaveAttribute("data-cursor", "true");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/issues\//);
});
