import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { agentIssue, failSession, forceTheme, SAME_ORIGIN } from "./helpers";

// PLAN-044: every app screen, WCAG 2.0/2.1/2.2 A + AA tags, both themes,
// desktop and phone widths. Zero violations gates the run.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const APP_PAGES = [
  "/my-issues",
  "/board",
  "/triage",
  "/review",
  "/cycle",
  "/issues",
  "/issues/:key",
  "/insights",
  "/roadmap",
  "/roadmap?push=1",
  "/projects/:project",
  "/projects/:project/updates",
  "/activity",
  "/settings",
  "/settings/tokens",
  "/settings/members",
  "/settings/invites",
  "/settings/providers",
  "/settings/ai",
  "/settings/ai/openrouter",
  "/settings/agents/connect",
];

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "390", width: 390, height: 844 },
] as const;
const THEMES = ["dark", "light"] as const;

// No \b anchors: the page header, list rows and key/title are adjacent flex
// items, so text can read "cycleE2E-1a11y fixture issue" with no separators.
const KEY = /[A-Z][A-Z0-9]*-\d+/;

async function issueKey(page: Page): Promise<string> {
  await page.goto("/issues");
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });
  // the layout hydrates before the streamed page swaps in: wait for visible content
  await page.locator("main:visible").first().waitFor({ timeout: 40_000 });
  await page.locator("[data-issue-row]:visible, :text('No issues')").first().waitFor({ timeout: 40_000 }).catch(() => undefined);
  let match = (await page.locator("main:visible").first().innerText()).match(KEY);
  if (!match) {
    await page.keyboard.press("c");
    const dialog = page.getByRole("dialog", { name: "Quick create issue" });
    await dialog.getByPlaceholder("Issue title").fill("a11y fixture issue");
    await dialog.getByRole("button", { name: "Create issue" }).click();
    await expect(dialog).not.toBeVisible();
    await page.goto("/issues");
    await expect(page.locator("main:visible").first()).toContainText(KEY);
    match = (await page.locator("main:visible").first().innerText()).match(KEY);
  }
  return match![0];
}

// The landing hero loads after idle. Scan only once it has settled: mounted
// (live), fell back (no WebGL) or, with reduced motion, never starts (static).
async function heroSettled(page: Page) {
  const motionOff = await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (motionOff) return;
  await expect(page.locator("[data-hero]")).toHaveAttribute("data-hero", /^(live|fallback)$/, { timeout: 15_000 });
}

async function scan(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.help}\n    ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join("\n    ")}`,
  );
}

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`axe ${theme} @${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      let key = "";
      let projectId = "";
      test.beforeAll(async ({ browser }) => {
        test.setTimeout(90_000);
        const ctx = await browser.newContext({ storageState: "tests/.auth/session.json" });
        const page = await ctx.newPage();
        key = await issueKey(page);
        // a project with one status update, for the project page scan
        const made = await page.request.post("/api/projects", { headers: SAME_ORIGIN, data: { name: `a11y project ${Date.now()}` } });
        expect(made.ok(), "a11y project fixture").toBeTruthy();
        projectId = ((await made.json()) as { id: string }).id;
        const posted = await page.request.post(`/api/projects/${projectId}/updates`, { headers: SAME_ORIGIN, data: { health: "at_risk", body: "**a11y** fixture update" } });
        expect(posted.status(), "a11y status update fixture").toBe(201);
        await ctx.close();
      });

      for (const path of APP_PAGES) {
        test(`@a11y ${path}`, async ({ page }) => {
          await page.goto(path.replace(":key", key).replace(":project", projectId));
          await page.waitForLoadState("networkidle");
          await forceTheme(page, theme);
          const violations = await scan(page);
          expect(violations, violations.join("\n")).toHaveLength(0);
        });
      }
    });
  }
}

test.describe("axe logged-out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const [theme, path] of THEMES.flatMap((t) => ["/", "/login"].map((p) => [t, p] as const))) {
    test(`@a11y ${path} ${theme}`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      if (path === "/") await heroSettled(page);
      await forceTheme(page, theme);
      const violations = await scan(page);
      expect(violations, violations.join("\n")).toHaveLength(0);
    });
  }
});

// targeted high-contrast dark sweep: the six highest-traffic surfaces, both widths
const HC_PAGES = ["/", "/login", "/issues", "/board", "/projects/:project", "/settings/appearance"] as const;
const HC_LOGGED_OUT = new Set<(typeof HC_PAGES)[number]>(["/", "/login"]);
for (const vp of VIEWPORTS) {
  test.describe(`axe hc-dark @${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });
    let projectId = "";
    test.beforeAll(async ({ browser }) => {
      const ctx = await browser.newContext({ storageState: "tests/.auth/session.json" });
      const page = await ctx.newPage();
      const made = await page.request.post("/api/projects", {
        headers: SAME_ORIGIN,
        data: { name: `hc-dark project ${Date.now()}` },
      });
      expect(made.ok(), "hc-dark project fixture").toBeTruthy();
      projectId = ((await made.json()) as { id: string }).id;
      await ctx.close();
    });
    for (const path of HC_PAGES) {
      test(`@a11y ${path} hc-dark`, async ({ browser, page }) => {
        let p = page;
        let ctx: Awaited<ReturnType<typeof browser.newContext>> | undefined;
        if (HC_LOGGED_OUT.has(path)) {
          ctx = await browser.newContext({
            viewport: { width: vp.width, height: vp.height },
            storageState: { cookies: [], origins: [] },
          });
          p = await ctx.newPage();
        }
        await p.goto(path.replace(":project", projectId));
        await p.waitForLoadState("networkidle");
        if (path === "/") await heroSettled(p);
        await forceTheme(p, "hc-dark");
        const violations = await scan(p);
        await ctx?.close();
        expect(violations, violations.join("\n")).toHaveLength(0);
      });
    }
  });
}

// landing with the hero in each state: motion allowed (canvas or fallback) and reduced motion (static mark)
for (const reducedMotion of ["no-preference", "reduce"] as const) {
  for (const vp of VIEWPORTS) {
    test.describe(`axe landing ${reducedMotion} @${vp.name}`, () => {
      test.use({ storageState: { cookies: [], origins: [] }, reducedMotion, viewport: { width: vp.width, height: vp.height } });
      test("@a11y /", async ({ page }) => {
        await page.goto("/");
        await page.waitForLoadState("networkidle");
        await heroSettled(page);
        const violations = await scan(page);
        expect(violations, violations.join("\n")).toHaveLength(0);
      });
    });
  }
}

// the grouped sidebar with the project switcher open, and the collapsed rail (both themes)
for (const theme of THEMES) {
  test.describe(`axe sidebar ${theme}`, () => {
    test.use({ viewport: { width: 1280, height: 800 } });
    test(`@a11y sidebar + switcher + rail`, async ({ page }) => {
      await page.goto("/my-issues");
      await page.waitForSelector("[data-qc-ready]", { timeout: 20_000 });
      await forceTheme(page, theme);
      let v = await scan(page);
      expect(v, `sidebar: ${v.join("\n")}`).toHaveLength(0);
      await page.getByRole("button", { name: /^Switch project, current:/ }).click();
      await expect(page.getByRole("dialog", { name: "Switch project" })).toBeVisible();
      v = await scan(page);
      expect(v, `switcher: ${v.join("\n")}`).toHaveLength(0);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      v = await scan(page);
      expect(v, `rail: ${v.join("\n")}`).toHaveLength(0);
      await page.getByRole("button", { name: "Expand sidebar" }).click();
    });
  });
}

// overlays: peek panel, picker popover, palette, bulk bar (both themes, both widths)
for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`axe overlays ${theme} @${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      test(`@a11y peek + picker + palette`, async ({ page }) => {
        await page.goto("/issues");
        await page.waitForSelector("[data-qc-ready]", { timeout: 20_000 });
        await forceTheme(page, theme);
        const row = page.locator("[data-issue-row]").first();
        await row.hover();
        await page.keyboard.press("Space");
        await expect(page.getByRole("complementary", { name: /^Peek / })).toBeVisible();
        await page.getByRole("heading").filter({ hasText: /./ }).first().waitFor();
        await page.waitForTimeout(400);
        let v = await scan(page);
        expect(v, `peek: ${v.join("\n")}`).toHaveLength(0);
        await page.keyboard.press("Escape");
        await row.hover();
        await page.keyboard.press("s");
        await expect(page.getByRole("dialog", { name: "Set state" })).toBeVisible();
        v = await scan(page);
        expect(v, `picker: ${v.join("\n")}`).toHaveLength(0);
        await page.keyboard.press("Escape");
        await page.keyboard.press("Control+k");
        await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
        v = await scan(page);
        expect(v, `palette: ${v.join("\n")}`).toHaveLength(0);
      });
    });
  }
}

// issue detail with an agent identity, a failed session and an agent state change
for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`axe provenance ${theme} @${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      test(`@a11y /issues/:key with agent session`, async ({ page }) => {
        const f = await agentIssue(page, "a11y");
        const patch = await fetch(`${f.ws}/issues/${f.issueKey}`, { method: "PATCH", headers: { "content-type": "application/json", authorization: `Bearer ${f.key}` }, body: JSON.stringify({ state: "todo" }) });
        expect(patch.ok).toBeTruthy();
        await failSession(f);
        await page.goto(`/issues/${f.issueKey}`);
        await page.waitForLoadState("networkidle");
        await forceTheme(page, theme);
        const violations = await scan(page);
        expect(violations, violations.join("\n")).toHaveLength(0);
      });
    });
  }
}
