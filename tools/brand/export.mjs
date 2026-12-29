// Regenerates raster brand exports from the hand-written SVGs in assets/brand.
// Colors come from packages/silver-lining/tokens.json. Uses `resvg` when it is
// on PATH, otherwise Chromium via the workspace's Playwright install. ImageMagick
// only packs the multi-size favicon.ico.
// Run: node tools/brand/export.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "../..");
const brand = path.join(root, "assets/brand");
const app = path.join(root, "apps/web/app");
const pub = path.join(root, "apps/web/public/brand");
const tokens = JSON.parse(readFileSync(path.join(root, "packages/silver-lining/tokens.json"), "utf8"));
const dark = tokens.themes.dark.tokens;
mkdirSync(pub, { recursive: true });
mkdirSync(path.join(pub, "marks"), { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), "tly-brand-"));

const inner = (file) =>
  readFileSync(path.join(brand, file), "utf8")
    .trim()
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>.*?<\/title>/, "");

const hasResvg = spawnSync("resvg", ["--version"], { stdio: "ignore" }).status === 0;
let browser;
let page;
if (!hasResvg) {
  const requireE2e = createRequire(path.join(root, "tools/e2e/package.json"));
  const { chromium } = requireE2e("@playwright/test");
  browser = await chromium.launch();
  page = await browser.newPage({ deviceScaleFactor: 1 });
}

const renderPath = async (src, out, { width, height } = {}) => {
  if (hasResvg) {
    const args = [];
    if (width && height) args.unshift("-w", String(width), "-h", String(height));
    execFileSync("resvg", [...args, src, out]);
    return;
  }
  const w = width ?? 32;
  const h = height ?? 32;
  await page.setViewportSize({ width: w, height: h });
  await page.goto(pathToFileURL(src).href, { waitUntil: "load" });
  await page.screenshot({ path: out, omitBackground: true, animations: "disabled" });
};

const render = async (svg, out, size) => {
  const src = path.join(tmp, path.basename(out) + ".svg");
  writeFileSync(src, svg);
  await renderPath(src, out, size);
};

// mark on a square tile (dark obsidian canvas), padded so maskable crops keep the mark
const tile = (size, pad) => {
  const s = (size - 2 * pad) / 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${dark["surface-1"]}"/><g transform="translate(${pad} ${pad}) scale(${s})">${inner("mark-dark.svg")}</g></svg>`;
};

try {
  await render(tile(180, 28), path.join(app, "apple-icon.png"), { width: 180, height: 180 });
  await render(tile(192, 30), path.join(pub, "icon-192.png"), { width: 192, height: 192 });
  await render(tile(512, 80), path.join(pub, "icon-512.png"), { width: 512, height: 512 });

  // favicon.ico: 16px optimized variant + 32px full mark (light variant, transparent)
  const f16 = path.join(tmp, "f16.png");
  const f32 = path.join(tmp, "f32.png");
  await render(readFileSync(path.join(brand, "mark-small.svg"), "utf8"), f16, { width: 16, height: 16 });
  await render(readFileSync(path.join(brand, "mark.svg"), "utf8"), f32, { width: 32, height: 32 });
  execFileSync("magick", [f16, f32, path.join(app, "favicon.ico")]);

  // Open Graph / Twitter: lockup on obsidian canvas, 1200x630
  const w = 169 * 5;
  const og = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630"><rect width="1200" height="630" fill="${dark.canvas}"/><rect x="40" y="40" width="1120" height="550" rx="14" fill="${dark["surface-1"]}" stroke="${dark.lining}" stroke-width="2"/><g transform="translate(${(1200 - w) / 2} ${315 - 100}) scale(5)">${inner("lockup-dark.svg")}</g></svg>`;
  await render(og, path.join(app, "opengraph-image.png"), { width: 1200, height: 630 });
  await render(og, path.join(app, "twitter-image.png"), { width: 1200, height: 630 });

  // Sync hand-written SVGs to the app and public brand folders.
  copyFileSync(path.join(brand, "icon.svg"), path.join(app, "icon.svg"));
  for (const file of ["glint.svg", "mark-dark.svg", "mark-small-dark.svg"]) {
    copyFileSync(path.join(brand, file), path.join(pub, file));
  }

  // App mark tile used on the workspaces/project list.
  const appMark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" fill="none" role="img" aria-label="Tallyline"><title>Tallyline</title><rect width="32" height="32" rx="7" fill="${dark["surface-1"]}"/><g transform="translate(4.5 4.5) scale(0.71875)">${inner("mark-dark.svg")}</g></svg>\n`;
  writeFileSync(path.join(pub, "marks/tallyline.svg"), appMark);

  // Review renders kept beside the source SVGs.
  await renderPath(path.join(brand, "preview-sheet.svg"), path.join(brand, "preview/preview-sheet.png"), { width: 960, height: 420 });
  await renderPath(path.join(brand, "social-card.svg"), path.join(brand, "preview/social-card.png"), { width: 1280, height: 640 });

  console.log(`brand exports written via ${hasResvg ? "resvg" : "chromium"}`);
} finally {
  await browser?.close();
  rmSync(tmp, { recursive: true, force: true });
}
