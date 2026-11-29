import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { followCore, MOCK_SCREENS } from "../../../apps/web/lib/design-fixtures";
import {
  FONT_FAMILIES,
  PROBES,
  probeAxe,
  probeClipping,
  probeFonts,
  probeKitControls,
  probeOverflow,
  probeRowHeight,
  runProbes,
  type ProbeName,
  type ProbeResult,
} from "../lib/layout-probes";
import { resolvePath, SCREENS, THEMES, VIEWPORTS } from "../lib/screens";
import { forceTheme, SAME_ORIGIN } from "./helpers";

// Design gate (R24, R27): every primary screen at 1440x900 and 390x844, in both themes, through
// the layout probes. Violations are baselined per screen and probe in design-gate-baseline.json:
// a count may only fall. Over the baseline fails; under it fails until the baseline is lowered
// (DESIGN_GATE_UPDATE=1), so migrated screens cannot regress. DESIGN_GATE_SEED=1 records
// today's state and is how the file was first written. U13 deletes the baseline.
//
// Run with `pnpm test:design-gate`. Everything here is tagged @design-gate; `pnpm test:e2e`
// leaves the tag out so the gate does not run twice.

const BASELINE_PATH = new URL("../design-gate-baseline.json", import.meta.url);

interface Baseline {
  _comment?: string;
  /** Follow screens U8 has not built yet. Shrink only: U8 removes entries as it lands them. */
  pendingFollow: string[];
  screens: Record<string, Partial<Record<ProbeName, number>>>;
}

const baseline: Baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
// Playwright restarts the worker after a failed test, so observations live on disk (the output
// directory is cleared at the start of every run), not in module state.
const OBSERVED_DIR = new URL("../test-results/gate-observed/", import.meta.url);
const SEEDING = process.env.DESIGN_GATE_SEED === "1";
if (SEEDING && process.env.CI) throw new Error("DESIGN_GATE_SEED records today's state and must never run in CI");

function record(screen: string, variant: string, result: ProbeResult) {
  mkdirSync(OBSERVED_DIR, { recursive: true });
  const counts = Object.fromEntries(PROBES.map((p) => [p, result[p].length]));
  writeFileSync(new URL(`${screen.replace(/[^\w.-]/g, "_")}__${variant}.json`, OBSERVED_DIR), JSON.stringify({ screen, variant, counts }));
}

function readObserved(): Map<string, { max: Partial<Record<ProbeName, number>>; variants: Set<string> }> {
  const out = new Map<string, { max: Partial<Record<ProbeName, number>>; variants: Set<string> }>();
  let files: string[] = [];
  try {
    files = readdirSync(OBSERVED_DIR);
  } catch {
    return out;
  }
  for (const f of files) {
    const rec = JSON.parse(readFileSync(new URL(f, OBSERVED_DIR), "utf8")) as { screen: string; variant: string; counts: Record<ProbeName, number> };
    const o = out.get(rec.screen) ?? { max: {}, variants: new Set<string>() };
    o.variants.add(rec.variant);
    for (const p of PROBES) o.max[p] = Math.max(o.max[p] ?? 0, rec.counts[p] ?? 0);
    out.set(rec.screen, o);
  }
  return out;
}

function overBaseline(screen: string, result: ProbeResult): string[] {
  const allowed = baseline.screens[screen] ?? {};
  const out: string[] = [];
  for (const p of PROBES) {
    const n = result[p].length;
    const max = allowed[p] ?? 0;
    if (n > max) out.push(`${p}: ${n} violation(s), baseline allows ${max}\n    ${result[p].slice(0, 8).join("\n    ")}`);
  }
  return out;
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
}

const targets = [
  ...SCREENS.map((s) => ({ key: s.name, path: s.path, out: s.kind === "out" })),
  ...MOCK_SCREENS.map((m) => ({ key: `mock:${m.slug}`, path: `/design/mocks/${m.slug}`, out: false })),
];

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

  test("fonts fail when the token faces are blocked", async ({ page }) => {
    await page.route(/\.woff2?(\?.*)?$/, (route) => route.abort());
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    const blocked = await probeFonts(page);
    expect(blocked.join("\n")).toContain(FONT_FAMILIES.sans);
  });

  test("fonts pass when the token faces load", async ({ page }) => {
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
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
          await settle(page);
          const failures: string[] = [];
          for (const theme of THEMES) {
            await forceTheme(page, theme);
            const result = await runProbes(page);
            record(target.key, `${vp.name}-${theme}`, result);
            failures.push(...overBaseline(target.key, result).map((f) => `[${theme}] ${f}`));
          }
          if (!SEEDING) expect(failures, failures.join("\n")).toEqual([]);
        } finally {
          await ctx.close();
        }
      });
    }
  }

  test("the baseline only shrinks: lower it when a screen improves", () => {
    const observed = readObserved();
    const complete = (v: Set<string>) => VIEWPORTS.every((vp) => THEMES.every((t) => v.has(`${vp.name}-${t}`)));
    const slack: string[] = [];
    const known = new Set(targets.map((t) => t.key));
    for (const screen of Object.keys(baseline.screens)) {
      if (!known.has(screen)) slack.push(`${screen}: not a gated screen any more, delete it from the baseline`);
    }
    const next: Baseline["screens"] = {};
    for (const [screen, allowed] of Object.entries(baseline.screens)) {
      const o = observed.get(screen);
      next[screen] = { ...allowed };
      if (!o || !complete(o.variants)) continue;
      for (const p of PROBES) {
        const had = allowed[p] ?? 0;
        const now = o.max[p] ?? 0;
        if (now < had) {
          slack.push(`${screen} ${p}: ${now} now, baseline says ${had}`);
          next[screen]![p] = now;
        }
      }
    }
    if (SEEDING || process.env.DESIGN_GATE_UPDATE === "1") {
      // screens this run did not observe keep their allowance
      const seeded: Baseline["screens"] = { ...baseline.screens };
      for (const [screen, o] of observed) {
        const counts: Partial<Record<ProbeName, number>> = {};
        for (const p of PROBES) {
          const now = o.max[p] ?? 0;
          const had = baseline.screens[screen]?.[p];
          // update mode only lowers; seed mode records today's state
          const value = SEEDING ? now : Math.min(had ?? 0, now);
          if (value > 0) counts[p] = value;
        }
        if (Object.keys(counts).length > 0) seeded[screen] = counts;
        else delete seeded[screen];
      }
      writeFileSync(BASELINE_PATH, `${JSON.stringify({ ...baseline, screens: seeded }, null, 2)}\n`);
      return;
    }
    expect(slack, `lower design-gate-baseline.json (DESIGN_GATE_UPDATE=1):\n${slack.join("\n")}`).toEqual([]);
  });
});

// R25: each Follow panel is forced into loading, empty and error. U8 builds the panels and owns
// this matrix. Contract: a panel is an element with data-follow-panel="<id>". Until U8 lands,
// pendingFollow in the baseline lists the screens that do not exist yet. That list may only
// shrink: the test below fails as soon as a panel appears while an entry remains, so U8 has to
// delete the entries, which switches the matrix on.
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

  test("pending Follow screens are exactly those that do not exist yet", async ({ page }) => {
    await page.goto(`/projects/${IDS.project}`);
    await settle(page);
    const built = await page.locator("[data-follow-panel]").count();
    if (baseline.pendingFollow.length > 0) {
      expect(built, `data-follow-panel exists now: delete pendingFollow (${baseline.pendingFollow.join(", ")}) from design-gate-baseline.json so the state matrix runs`).toBe(0);
    } else {
      expect(built, "the Follow screen renders its panels").toBeGreaterThanOrEqual(FOLLOW_PANELS.length);
    }
  });

  for (const state of FOLLOW_STATES) {
    test(`every Follow panel handles ${state}`, async ({ page }) => {
      test.skip(baseline.pendingFollow.length > 0, `Follow screens pending (U8): ${baseline.pendingFollow.join(", ")}`);
      await forceFollow(page, state);
      await page.goto(`/projects/${IDS.project}`);
      await page.waitForLoadState("domcontentloaded");
      for (const id of FOLLOW_PANELS) {
        const panel = page.locator(`[data-follow-panel="${id}"]`);
        await expect(panel, `${id} panel renders`).toBeVisible();
        const marker = { loading: "skeleton", empty: "empty-state", error: "error-state" }[state];
        await expect(panel.locator(`[data-sl-control^="${marker}"]`).first(), `${id} shows its ${state} state`).toBeVisible({ timeout: 8_000 });
        expect(await panel.locator("[role=progressbar], .animate-spin").count(), `${id} must not show a spinner`).toBe(0);
        expect(((await panel.innerText()).trim().length > 0) || state === "loading", `${id} is not blank`).toBeTruthy();
      }
    });
  }
});
