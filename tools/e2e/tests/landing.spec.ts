import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "e2e@tallyline.test";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-test-password-42";
const HERO_NAME = /Tallyline, a self-hostable, agent-native issue tracker/;
const landingHero = (page: Page) => page.getByRole("heading", { level: 1, name: HERO_NAME });

test.describe("logged out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("landing leads with a real product demo instead of a screenshot gallery", async ({ page }) => {
    await page.goto("/");
    await expect(landingHero(page)).toBeVisible();
    const video = page.locator("video");
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute("poster", "/landing/product-demo-poster.webp");
    await expect(video).toHaveAttribute("width", "1600");
    await expect(video).toHaveAttribute("height", "900");
    await expect(video).toHaveAttribute("src", "/landing/product-demo.mp4");
    await expect(video).toHaveAttribute("muted", "");
    await expect(video).toHaveAttribute("loop", "");
    await expect(video).toHaveAttribute("playsinline", "");
    await expect(page.locator("#product-demo-caption")).toContainText("Approve agent work from the review queue");
    await expect(page.getByRole("heading", { level: 2, name: "Real screens." })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toHaveAttribute("href", "/login");
    await expect(page.getByRole("link", { name: "AGPL-3.0 license" })).toBeVisible();
  });

  test("hero: server-rendered typography, no canvas, motion respects reduced motion", async ({ browser }) => {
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
      expect(html).toContain("Tallyline, a self-hostable, agent-native issue tracker");
      expect(html).toMatch(/<title>[^<]*issue tracker[^<]*<\/title>/);
      await page.waitForLoadState("networkidle");
      const animation = await page
        .locator(".landing-rise")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName);
      const canvases = await page.locator("canvas").count();
      await ctx.close();
      return { animation, canvases };
    };
    const reduced = await run("reduce");
    expect(reduced).toEqual({ animation: "none", canvases: 0 });
    const moving = await run("no-preference");
    expect(moving).toEqual({ animation: "landing-rise", canvases: 0 });
    expect(errors).toEqual([]);
  });

  test("demo video loops on its own, pauses under reduced motion, and has a working control", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL;
    const reducedCtx = await browser.newContext({
      ...(baseURL ? { baseURL } : {}),
      reducedMotion: "reduce",
      storageState: { cookies: [], origins: [] },
    });
    const reducedPage = await reducedCtx.newPage();
    await reducedPage.goto("/");
    await reducedPage.waitForLoadState("networkidle");
    const reducedVideo = reducedPage.locator("video");
    await expect(reducedVideo).toBeVisible();
    expect(await reducedVideo.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true);
    await expect(reducedPage.getByRole("button", { name: "Play product demo" })).toBeVisible();
    await reducedCtx.close();

    const movingCtx = await browser.newContext({
      ...(baseURL ? { baseURL } : {}),
      reducedMotion: "no-preference",
      storageState: { cookies: [], origins: [] },
    });
    const page = await movingCtx.newPage();
    await page.goto("/");
    const video = page.locator("video");
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused), { timeout: 5000 }).toBe(false);
    const pause = page.getByRole("button", { name: "Pause product demo" });
    await expect(pause).toBeVisible();
    await pause.click();
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true);
    const play = page.getByRole("button", { name: "Play product demo" });
    await expect(play).toBeVisible();

    // An explicit pause outranks a later reduced-motion change.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(100);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForTimeout(250);
    expect(await video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true);
    await expect(play).toBeVisible();

    await play.click();
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(false);

    // Without an explicit pause, preference changes may pause and resume playback.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(false);
    await movingCtx.close();
  });

  test("hero keeps the copy and primary call to action in the first viewport", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL;
    const sizes = [
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1280, 720],
      [1338, 868],
      [1440, 900],
    ] as const;
    for (const [width, height] of sizes) {
      const ctx = await browser.newContext({
        ...(baseURL ? { baseURL } : {}),
        viewport: { width, height },
        storageState: { cookies: [], origins: [] },
      });
      const page = await ctx.newPage();
      await page.goto("/");
      await expect(landingHero(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const box = await page.evaluate(() => {
        const hero = document.querySelector(".landing-hero")!.getBoundingClientRect();
        const cta = document.querySelector(".landing-cta")!.getBoundingClientRect();
        return {
          heroTop: hero.top,
          ctaBottom: cta.bottom,
          pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      expect(box.pageFits, `${width}x${height} page width`).toBe(true);
      expect(box.heroTop, `${width}x${height} hero top`).toBeGreaterThanOrEqual(0);
      expect(box.ctaBottom, `${width}x${height} CTA bottom`).toBeLessThanOrEqual(height);
      await ctx.close();
    }
  });

  test("connect section pairs MCP, REST, and CLI with aligned code plates", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL;
    const sizes = [
      [390, 844],
      [1024, 768],
      [1338, 868],
      [1440, 900],
    ] as const;
    for (const [width, height] of sizes) {
      const ctx = await browser.newContext({
        ...(baseURL ? { baseURL } : {}),
        viewport: { width, height },
        storageState: { cookies: [], origins: [] },
      });
      const page = await ctx.newPage();
      await page.goto("/");
      const heading = page.getByRole("heading", { level: 2, name: "Three ways in." });
      await heading.scrollIntoViewIfNeeded();
      await expect(heading).toHaveText("Three ways in.");
      const captions = page.locator("#connect figcaption");
      await expect(captions).toHaveCount(3);
      await expect(captions.nth(0)).toContainText("MCP config for Claude Code or Cursor");
      await expect(captions.nth(1)).toContainText("REST: create an agent and its key");
      await expect(captions.nth(2)).toContainText("CLI: work the board");
      const plates = page.locator("#connect pre");
      await expect(plates.nth(0)).toContainText('"command": "tallyline-mcp"');
      await expect(plates.nth(1)).toContainText("/agents/$ID/keys");
      await expect(plates.nth(2)).toContainText("tallyline ready --json");
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const pres = [...document.querySelectorAll("#connect pre")];
        return {
          firstBottom: pres[0]!.getBoundingClientRect().bottom,
          lastBottom: pres[pres.length - 1]!.getBoundingClientRect().bottom,
          pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      if (width >= 1024) {
        expect(Math.abs(layout.firstBottom - layout.lastBottom), `${width}x${height} plate bottoms`).toBeLessThanOrEqual(1);
      }
      expect(layout.pageFits, `${width}x${height} page width`).toBe(true);
      await ctx.close();
    }
  });

  test("demo stacks below the centered hero in a 16:9 frame at every width", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL;
    const sizes = [
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1338, 868],
      [1440, 900],
    ] as const;
    for (const [width, height] of sizes) {
      const ctx = await browser.newContext({
        ...(baseURL ? { baseURL } : {}),
        viewport: { width, height },
        storageState: { cookies: [], origins: [] },
      });
      const page = await ctx.newPage();
      await page.goto("/");
      await expect(landingHero(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const frame = document.querySelector(".landing-hero video")!.getBoundingClientRect();
        const facts = document.querySelector(".landing-hero ul")!.getBoundingClientRect();
        return {
          frameWidth: frame.width,
          frameHeight: frame.height,
          frameTop: frame.top,
          factsBottom: facts.bottom,
          pageFits: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      expect(layout.pageFits, `${width}x${height} page width`).toBe(true);
      expect(Math.abs(layout.frameWidth / layout.frameHeight - 16 / 9), `${width}x${height} aspect`).toBeLessThan(0.02);
      expect(layout.frameTop, `${width}x${height} demo below hero copy`).toBeGreaterThan(layout.factsBottom);
      await ctx.close();
    }
  });

  test("section anchors land headings below the sticky header", async ({ page }) => {
    await page.goto("/");
    const header = page.locator("header");
    await expect(header).toBeVisible();
    for (const id of ["jobs", "connect", "self-host", "faq", "pricing"]) {
      await page.locator(`header nav a[href="#${id}"]`).click();
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      const heading = page.locator(`#${id} h2`).first();
      await expect(heading).toBeVisible();
      const headingBox = await heading.boundingBox();
      const headerBox = await header.boundingBox();
      expect(headingBox).not.toBeNull();
      expect(headerBox).not.toBeNull();
      expect(headingBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
      expect(headingBox!.y).toBeLessThan(260);
    }

    await page.evaluate(() => {
      window.location.hash = "#provenance";
    });
    await expect(page).toHaveURL(/#provenance$/);
    const card = page.locator("#provenance article");
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    const headerBox = await header.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(headerBox).not.toBeNull();
    expect(cardBox!.y).toBeGreaterThanOrEqual(headerBox!.y + headerBox!.height);
  });

  test("hero word cycle ends on a complete word within five seconds", async ({ browser }) => {
    const baseURL = test.info().project.use.baseURL;
    const ctx = await browser.newContext({
      ...(baseURL ? { baseURL } : {}),
      reducedMotion: "no-preference",
      storageState: { cookies: [], origins: [] },
    });
    const page = await ctx.newPage();
    await page.goto("/");
    await expect(landingHero(page)).toBeVisible();
    const word = page.locator("[data-landing-word]");
    await expect(word).toHaveAttribute("data-landing-word", "agents.");
    await expect(word).toHaveAttribute("data-landing-word", "teammates.", {
      timeout: 5_500,
    });
    await page.waitForTimeout(1_000);
    await expect(word).toHaveAttribute("data-landing-word", "teammates.");
    await ctx.close();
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
        .filter({ has: page.locator("article") })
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
        .filter({ has: page.locator("article") })
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length);
      expect(columns).toBe(1);
    });
  });
});

test.describe("logged in", () => {
  test("landing stays reachable and links back into the app", async ({ page }) => {
    await page.goto("/");
    await expect(landingHero(page)).toBeVisible();
    const open = page.getByRole("link", { name: "Open app" }).first();
    await expect(open).toHaveAttribute("href", "/workspaces");
    await open.click();
    await expect(page).toHaveURL(/\/(workspaces|overview|my-issues)/);
  });
});
