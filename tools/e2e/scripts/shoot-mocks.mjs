// Screenshot the Design v1 mock screens: node shoot-mocks.mjs [outDir]
// Renders /design/mocks/<screen> from the real web app (next dev, never a production
// build: the route group 404s there). Both themes, 1440x900 and 390x844, named
// <screen>-<width>-<theme>.png. Default outDir is docs/design/v1/mocks.
// Auth: signs in through /api/login like shoot.mjs. The mocks read no API data, so
// SHOOT_NO_API=1 skips the login and sets a placeholder session cookie instead
// (middleware only checks that the cookie exists), which lets `next dev` run alone.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const WEB = `http://localhost:${process.env.E2E_WEB_PORT ?? "3100"}`;
const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? path.resolve(here, "../../../docs/design/v1/mocks");
mkdirSync(out, { recursive: true });
const only = process.env.SHOOT_ONLY?.split(",");

export const MOCK_SLUGS = [
  "overview", "follow", "follow-detail", "follow-loading", "follow-empty", "follow-error",
  "follow-error-core", "follow-ci-permission", "follow-no-repo", "issues", "issue-detail",
  "board", "roadmap", "settings",
];
const unknown = (only ?? []).filter((s) => !MOCK_SLUGS.includes(s));
if (unknown.length) throw new Error(`unknown SHOOT_ONLY slug(s): ${unknown.join(", ")}`);
const sizes = [["1440", 1440, 900], ["390", 390, 844]];

const browser = await chromium.launch();
let state;
if (process.env.SHOOT_NO_API === "1") {
  state = { cookies: [{ name: "tly_session", value: "mock", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: -1 }], origins: [] };
} else {
  const ctx0 = await browser.newContext({ baseURL: WEB });
  const login = await ctx0.request.post("/api/login", {
    data: { email: process.env.SHOOT_EMAIL ?? "demo@tallyline.test", password: process.env.SHOOT_PASSWORD ?? "demo-password-4242" },
  });
  if (!login.ok()) throw new Error(`login ${login.status()}`);
  state = await ctx0.storageState();
  await ctx0.close();
}

let failed = 0;
for (const slug of MOCK_SLUGS) {
  if (only && !only.includes(slug)) continue;
  for (const [label, width, height] of sizes) {
    for (const theme of ["dark", "light"]) {
      const ctx = await browser.newContext({ baseURL: WEB, viewport: { width, height }, storageState: state, colorScheme: theme, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const res = await page.goto(`/design/mocks/${slug}`, { waitUntil: "networkidle" });
      if (!res || res.status() !== 200 || !page.url().endsWith(`/design/mocks/${slug}`)) {
        console.error(`${slug} ${label} ${theme}: HTTP ${res?.status()} at ${page.url()}`);
        failed++;
        await ctx.close();
        continue;
      }
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
      await page.evaluate(() => document.fonts.ready);
      const overlay = await page.evaluate(
        () => document.querySelector("nextjs-portal")?.shadowRoot?.querySelector("[role=dialog], dialog, [data-nextjs-dialog]")?.textContent?.trim() ?? "",
      );
      if (/(Runtime|Build|Console|Server) Error|Unhandled|Application error/i.test(overlay)) {
        console.error(`${slug} ${label} ${theme}: Next error overlay present: ${overlay.slice(0, 120)}`);
        failed++;
      }
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await page.screenshot({ path: path.join(out, `${slug}-${label}-${theme}.png`) });
      await ctx.close();
    }
  }
}
await browser.close();
if (failed) process.exit(1);
