import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "e2e@tallyline.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-test-password-42";
const landingHero = (page: Page) => page.getByRole("heading", { level: 1, name: /One board for humans and agents/ });

test.describe("logged out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("landing explains humans and agents on one board with real product screenshots", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /One board for humans and agents/ })).toBeVisible();
    // the hero is the tally mark: static markup first, a lazy canvas after
    await expect(page.locator("[data-hero]")).toBeVisible();
    for (const alt of [/issue list with the peek panel/, /review queue/, /activity log showing who changed the state/]) {
      const img = page.getByRole("img", { name: alt });
      await expect(img).toHaveCount(1);
      expect(await img.getAttribute("width")).toBe("1280");
      expect(await img.getAttribute("height")).toBe("800");
      expect(await img.getAttribute("src")).toMatch(/^\/landing\/.*-dark\.webp$/);
    }
    // light variants are served to light-scheme browsers
    expect(await page.locator('picture source[media="(prefers-color-scheme: light)"]').count()).toBeGreaterThanOrEqual(3);
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute("href", "/login");
    await expect(page.getByRole("link", { name: "AGPL-3.0 license" })).toBeVisible();
  });

  test("hero: interactive motion preview when motion is allowed, static snapshot otherwise", async ({ browser }) => {
    const errors: string[] = [];
    const baseURL = test.info().project.use.baseURL;
    const run = async (reducedMotion: "reduce" | "no-preference") => {
      const ctx = await browser.newContext({ ...(baseURL ? { baseURL } : {}), reducedMotion, storageState: { cookies: [], origins: [] } });
      const page = await ctx.newPage();
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      const res = await page.goto("/");
      // server-rendered and indexable: the copy and title are in the HTML itself
      const html = (await res!.text());
      expect(html).toContain("One board for humans");
      expect(html).toMatch(/<title>[^<]*issue tracker[^<]*<\/title>/);
      expect(html).toContain('data-hero="static"');
      await page.waitForLoadState("networkidle");
      const hero = page.locator("[data-hero]");
      if (reducedMotion === "reduce") await page.waitForTimeout(400);
      else await expect(hero).toHaveAttribute("data-hero", /^(live|fallback)$/, { timeout: 20_000 });
      const state = await hero.getAttribute("data-hero");
      const canvases = await page.locator("canvas").count();
      await ctx.close();
      return { state, canvases };
    };
    const reduced = await run("reduce");
    expect(reduced).toEqual({ state: "static", canvases: 0 });
    const moving = await run("no-preference");
    expect(moving).toEqual({ state: "live", canvases: 0 });
    expect(errors).toEqual([]);
  });

  test("section anchors land headings below the sticky frosted header", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("header").first();
    for (const id of ["jobs", "connect", "self-host", "faq", "pricing"]) {
      await page.locator(`header nav a[href="#${id}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const heading = page.locator(`#${id} h2`).first();
      await expect(heading).toBeVisible();
      const headerBox = await header.boundingBox();
      const headingBox = await heading.boundingBox();
      expect(headerBox).not.toBeNull();
      expect(headingBox).not.toBeNull();
      expect(headingBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height - 1);
    }
  });

  test("@hydration landing and login log no hydration warnings", async ({ page }) => {
    const bad: string[] = [];
    page.on("console", (m) => { if (/hydrat/i.test(m.text())) bad.push(m.text().slice(0, 200)); });
    for (const p of ["/", "/login"]) {
      await page.goto(p);
      await page.waitForLoadState("networkidle");
    }
    expect(bad).toEqual([]);
  });

  test("login: field contract, error contract, no layout shift from providers", async ({ page }) => {
    await page.goto("/login");
    const email = page.getByLabel("Email");
    await expect(email).toHaveAttribute("autocomplete", "email");
    await expect(page.getByLabel("Password")).toHaveAttribute("autocomplete", "current-password");
    const submit = page.getByRole("button", { name: "Sign in" });
    const before = await submit.boundingBox();
    await page.waitForLoadState("networkidle"); // methods fetched; providers (if any) append below the form
    expect(await submit.boundingBox()).toEqual(before);

    await email.fill("nobody@example.test");
    await page.getByLabel("Password").fill("wrong-password-123");
    await submit.click();
    const alert = page.getByRole("alert").filter({ hasText: "Could not sign in" });
    await expect(alert).toContainText("Could not sign in");
  });

  test("login with valid credentials lands in the app", async ({ page }) => {
    await page.goto("/login");
    await page.waitForSelector("form");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/(overview|my-issues)/);
  });

  test.describe("390", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("@a11y landing and login have no horizontal scroll on a phone", async ({ page }) => {
      for (const p of ["/", "/login"]) {
        await page.goto(p);
        if (p === "/") await expect(landingHero(page)).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), p).toBe(true);
      }
    });
    test("bento capabilities collapse to one column at 390", async ({ page }) => {
      await page.goto("/");
      await expect(landingHero(page)).toBeVisible();
      const columns = await page
        .locator("#jobs .grid")
        .first()
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length);
      expect(columns).toBe(1);
    });
    test("login: submit button holds its box across hydration on a phone", async ({ page }) => {
      await page.goto("/login");
      const submit = page.getByRole("button", { name: "Sign in" });
      const before = await submit.boundingBox();
      await page.waitForLoadState("networkidle");
      expect(await submit.boundingBox()).toEqual(before);
    });
  });

  test.describe("375", () => {
    test.use({ viewport: { width: 375, height: 812 } });
    test("@a11y landing has no horizontal scroll and collapses bento at 375", async ({ page }) => {
      await page.goto("/");
      // the page streams a Loading skeleton first; measure the real landing, not the skeleton
      await expect(landingHero(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const columns = await page
        .locator("#jobs .grid")
        .first()
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length);
      expect(columns).toBe(1);
    });
  });
});

test.describe("logged in", () => {
  test("landing stays reachable and links back into the app", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /One board for humans and agents/ })).toBeVisible();
    const open = page.getByRole("link", { name: "Open app" }).first();
    await expect(open).toHaveAttribute("href", "/workspaces");
    await open.click();
    await expect(page).toHaveURL(/\/(workspaces|overview|my-issues)/);
  });
});
