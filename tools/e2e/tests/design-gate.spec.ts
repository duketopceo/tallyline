import { expect, test, type Browser, type Page } from "@playwright/test";
import { followCore } from "../../../apps/web/lib/follow-test-fixtures";
import {
  FONT_FAMILIES,
  probeAxe,
  probeClipping,
  probeFonts,
  probeKitControls,
  probeOverflow,
  probeRowHeight,
  runProbes,
} from "../lib/layout-probes";
import { describeFailures } from "../lib/describe-failures";
import { expectedPathname, resolvePath, SCREENS, THEMES, VIEWPORTS } from "../lib/screens";
import { forceTheme, SAME_ORIGIN } from "./helpers";

// Design gate (R24, R27): every primary screen at 1440x900 and 390x844, in both themes, through
// the layout probes, at zero tolerance. Any probe violation on any screen fails; there is no
// baseline file and no exception list.
//
// Run with `pnpm test:design-gate` (the design-gate project). `pnpm test:e2e` runs this project
// first, then the rest, in one Playwright run.

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
}

const targets = SCREENS.map((s) => ({ key: s.name, path: s.path, out: s.kind === "out", screen: s }));

const IDS = { issue: "", project: "" };

async function makeFixtures(browser: Browser) {
  const ctx = await browser.newContext({ storageState: "tests/.auth/session.json" });
  const page = await ctx.newPage();
  const issue = await page.request.post("/api/issues", { headers: SAME_ORIGIN, data: { title: `design gate issue ${Date.now()}`, state: "backlog" } });
  expect(issue.ok(), "design gate issue fixture").toBeTruthy();
  IDS.issue = ((await issue.json()) as { key: string }).key;
  const project = await page.request.post("/api/projects", { headers: SAME_ORIGIN, data: { name: `design gate project ${Date.now()}` } });
  expect(project.ok(), "design gate project fixture").toBeTruthy();
  IDS.project = ((await project.json()) as { id: string }).id;
  await ctx.close();
}


test.describe("@design-gate probes catch what they claim to", () => {
  test.use({ storageState: { cookies: [], origins: [] }, viewport: { width: 1440, height: 900 } });

  test("overflow fails on a 1600 px wide element at 1440", async ({ page }) => {
    await page.setContent(`<body style="margin:0"><div style="width:1600px;height:20px">wide</div></body>`);
    expect((await probeOverflow(page)).length).toBeGreaterThan(0);
  });

  test("overflow passes on a fitted page", async ({ page }) => {
    await page.setContent(`<body style="margin:0"><div style="width:100%;height:20px">fits</div></body>`);
    expect(await probeOverflow(page)).toEqual([]);
  });

  test("clipping fails on truncated text without a title and passes with one", async ({ page }) => {
    const box = (attrs: string) =>
      `<body><div ${attrs} style="width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">a very long run title that cannot fit</div></body>`;
    await page.setContent(box(""));
    expect((await probeClipping(page)).length).toBeGreaterThan(0);
    await page.setContent(box(`title="a very long run title that cannot fit"`));
    expect(await probeClipping(page)).toEqual([]);
  });

  async function useAllTokenFaces(page: Page) {
    await page.evaluate(() => {
      for (const variable of ["--font-display", "--font-mono"]) {
        const sample = document.createElement("p");
        sample.textContent = "font probe";
        sample.style.fontFamily = `var(${variable})`;
        document.body.append(sample);
      }
    });
  }

  test("fonts fail when the token faces are blocked", async ({ page }) => {
    await page.route(/\.woff2?(\?.*)?$/, (route) => route.abort());
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await useAllTokenFaces(page);
    const blocked = (await probeFonts(page)).join("\n");
    expect(blocked).toContain(FONT_FAMILIES.sans);
    expect(blocked).toContain(FONT_FAMILIES.display);
    expect(blocked).toContain(FONT_FAMILIES.mono);
  });

  test("fonts pass when the token faces load", async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    await useAllTokenFaces(page);
    expect(await probeFonts(page)).toEqual([]);
  });

  test("kit controls: a raw button fails, a data-sl-control ancestor passes", async ({ page }) => {
    await page.setContent(`<body><button>raw</button></body>`);
    expect((await probeKitControls(page)).length).toBe(1);
    await page.setContent(`<body><span data-sl-control="button"><button>kit</button></span><input type="hidden" /></body>`);
    expect(await probeKitControls(page)).toEqual([]);
  });

  test("row height fails above 40 px on a pointer layout", async ({ page }) => {
    await page.setContent(`<body><div data-sl-control="row" style="height:56px">tall</div></body>`);
    expect((await probeRowHeight(page)).length).toBe(1);
    await page.setContent(`<body><div data-sl-control="row" style="height:36px">ok</div></body>`);
    expect(await probeRowHeight(page)).toEqual([]);
  });

  test("row height is not enforced on a touch layout", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.setContent(`<body><div data-sl-control="row" style="height:56px">tall</div></body>`);
    expect(await probeRowHeight(page)).toEqual([]);
  });

  test("axe fails on an image with no alt text", async ({ page }) => {
    await page.setContent(`<html lang="en"><head><title>t</title></head><body><main><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></main></body></html>`);
    expect((await probeAxe(page)).join()).toContain("image-alt");
  });
});

test.describe("@design-gate screens", () => {
  test.describe.configure({ timeout: 90_000 });
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90_000);
    await makeFixtures(browser);
  });


  for (const vp of VIEWPORTS) {
    for (const target of targets) {
      test(`${target.key} @${vp.name}`, async ({ browser }) => {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          storageState: target.out ? { cookies: [], origins: [] } : "tests/.auth/session.json",
        });
        const page = await ctx.newPage();
        try {
          const res = await page.goto(resolvePath(target.path, IDS));
          expect(res?.status(), `${target.path} status`).toBeLessThan(400);
          await page.waitForLoadState("load");
          expect(new URL(page.url()).pathname, `${target.path} must end on its own path (a redirect probes the wrong page)`).toBe(
            expectedPathname(target.screen, IDS),
          );
          await settle(page);
          const failures: string[] = [];
          for (const theme of THEMES) {
            await forceTheme(page, theme);
            const result = await runProbes(page);
            failures.push(...describeFailures(result).map((f) => `[${theme}] ${f}`));
          }
          expect(failures, failures.join("\n")).toEqual([]);
        } finally {
          await ctx.close();
        }
      });
    }
  }
});

// R25: each Follow panel is forced into loading, empty and error. Contract: a panel is an element
// with data-follow-panel="<id>". The matrix always runs.
const FOLLOW_PANELS = ["plans", "runs", "prs", "ci", "roadmap", "versions"] as const;
type FollowState = "loading" | "empty" | "error";
const FOLLOW_STATES: readonly FollowState[] = ["loading", "empty", "error"];

async function forceFollow(page: Page, state: FollowState) {
  const emptyCore = { ...followCore, plans: [], runs: [], runsOutsidePlan: [], pullRequests: [], milestones: [], currentMilestoneId: null };
  const emptyGithub = { state: "ok", asOf: null, items: [], message: null };
  await page.route("**/api/projects/*/follow**", async (route) => {
    const url = new URL(route.request().url());
    if (state === "loading") {
      await new Promise((r) => setTimeout(r, 4_000));
      return route.abort();
    }
    if (state === "error") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { message: "forced failure" } }) });
    const body = url.pathname.endsWith("/follow") ? emptyCore : emptyGithub;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
}

test.describe("@design-gate follow state matrix", () => {
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90_000);
    await makeFixtures(browser);
  });

  test("the Follow screen renders its panels", async ({ page }) => {
    await page.goto(`/projects/${IDS.project}`);
    await settle(page);
    // the fixture project has no bound repo (AE6): one "Bind a repo" panel stands in for CI and versions
    for (const id of ["runs", "plans", "prs", "roadmap", "bind-repo"]) {
      await expect(page.locator(`[data-follow-panel="${id}"]:visible`), `${id} panel renders`).toHaveCount(1);
    }
  });

  for (const state of FOLLOW_STATES) {
    test(`every Follow panel handles ${state}`, async ({ page }) => {
      await forceFollow(page, state);
      await page.goto(`/projects/${IDS.project}`);
      await page.waitForLoadState("domcontentloaded");
      for (const id of FOLLOW_PANELS) {
        // :visible, because while a Suspense boundary reveals, React keeps its hidden streamed copy in the DOM for a moment
        const panel = page.locator(`[data-follow-panel="${id}"]:visible`);
        await expect(panel, `${id} panel renders`).toBeVisible();
        const marker = { loading: "skeleton", empty: "empty-state", error: "error-state" }[state];
        await expect(panel.locator(`[data-sl-control^="${marker}"]`).first(), `${id} shows its ${state} state`).toBeVisible({ timeout: 8_000 });
        expect(await panel.locator("[role=progressbar], .animate-spin").count(), `${id} must not show a spinner`).toBe(0);
        expect(((await panel.innerText()).trim().length > 0) || state === "loading", `${id} is not blank`).toBeTruthy();
      }
    });
  }
});
