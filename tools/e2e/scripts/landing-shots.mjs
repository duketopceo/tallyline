// Product screenshots for the landing page: node landing-shots.mjs <outDir>
// Real 1280x800 WebP captures of a freshly seeded demo workspace
// (E2E_API_PORT=<api> node seed-demo.mjs), dark and light.
import { chromium } from "@playwright/test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const WEB = `http://localhost:${process.env.E2E_WEB_PORT ?? "3100"}`;
const out = process.argv[2];
if (!out) throw new Error("usage: node landing-shots.mjs <outDir>");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), "tly-landing-shots-"));
const hasMagick = spawnSync("magick", ["-version"], { stdio: "ignore" }).status === 0;

const toWebp = (png, webp) => {
  if (hasMagick) {
    execFileSync("magick", [png, "-quality", "82", webp]);
    return;
  }
  execFileSync("cwebp", ["-quiet", "-q", "82", png, "-o", webp]);
};

const browser = await chromium.launch();
try {
  const c0 = await browser.newContext({ baseURL: WEB });
  const login = await c0.request.post("/api/login", {
    headers: { "sec-fetch-site": "same-origin" },
    data: { email: "demo@tallyline.test", password: "demo-password-4242" },
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const state = await c0.storageState();
  await c0.close();

  const shots = [
    ["issue", `/issues/${process.env.SHOOT_ISSUE ?? "TLY-37"}`, async (p) => {
      await p.waitForSelector("#sessions");
    }],
    ["review", "/review", async (p) => {
      await p.waitForSelector('[aria-label="Evidence"]');
      await p.waitForTimeout(800);
    }],
    ["list", "/issues?group=state", async (p) => {
      await p.locator("[data-issue-row]:visible").nth(2).hover();
      await p.keyboard.press("Space");
      await p.waitForSelector('[aria-label^="Peek"]');
      await p.waitForTimeout(800);
    }],
    ["board", "/board", async (p) => {
      await p.getByText("Board", { exact: true }).first().waitFor();
      await p.waitForTimeout(800);
    }],
    ["triage", "/triage", async (p) => {
      await p.getByText("Triage", { exact: true }).first().waitFor();
      await p.waitForTimeout(600);
    }],
    ["roadmap", "/roadmap", async (p) => {
      await p.getByText("Roadmap", { exact: true }).first().waitFor();
      await p.waitForTimeout(800);
    }],
  ];
  for (const theme of ["dark", "light"]) {
    const ctx = await browser.newContext({
      baseURL: WEB,
      viewport: { width: 1280, height: 800 },
      storageState: state,
      deviceScaleFactor: 1,
      colorScheme: theme,
    });
    const page = await ctx.newPage();
    for (const [name, route, prep] of shots) {
      await page.goto(route, { waitUntil: "load" });
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      await page.waitForSelector("[data-qc-ready]", { timeout: 90000 });
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await prep(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const png = path.join(tmp, `${name}-${theme}.png`);
      await page.screenshot({ path: png });
      toWebp(png, path.join(out, `${name}-${theme}.webp`));
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
