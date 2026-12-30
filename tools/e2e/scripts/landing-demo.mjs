// Record the landing product demo from a clean seeded workspace.
//   E2E_WEB_PORT=3110 node tools/e2e/scripts/landing-demo.mjs [outDir]
// Seed first with: E2E_API_PORT=4100 node tools/e2e/scripts/seed-landing-demo.mjs
import { chromium } from "@playwright/test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const WEB = `http://localhost:${process.env.E2E_WEB_PORT ?? "3100"}`;
const out = process.argv[2] ?? "apps/web/public/landing";
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), "tly-landing-demo-"));
const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
if (!hasFfmpeg) throw new Error("ffmpeg is required");
const hasCwebp = spawnSync("cwebp", ["-version"], { stdio: "ignore" }).status === 0;
const hasMagick = spawnSync("magick", ["-version"], { stdio: "ignore" }).status === 0;

const CURSOR_SCRIPT = () => {
  const ID = "__tally_demo_cursor";
  const KEY = "__tally_demo_cursor_pos";
  let last = null;
  try {
    last = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    // first load
  }
  const mount = () => {
    if (document.getElementById(ID)) return;
    const style = document.createElement("style");
    style.textContent = `
      nextjs-portal { display: none !important; }
      #${ID} {
        position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none;
        width: 26px; height: 26px; will-change: transform;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.55));
      }
      .__tally_click_ring {
        position: fixed; z-index: 2147483646; pointer-events: none;
        width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 999px;
        border: 2px solid #d4a84f; box-shadow: 0 0 18px rgba(212, 168, 79, 0.65);
        animation: __tally_click 520ms cubic-bezier(.2,.8,.2,1) forwards;
      }
      @keyframes __tally_click {
        from { transform: scale(0.25); opacity: 0.95; }
        to { transform: scale(1.35); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
    const el = document.createElement("div");
    el.id = ID;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M4 2.5 21.5 13l-8 1.6L10 23z" fill="#f6f0df" stroke="#17130b" stroke-width="1.7" stroke-linejoin="round"/>' +
      "</svg>";
    const x = last?.x ?? Math.round(window.innerWidth * 0.58);
    const y = last?.y ?? Math.round(window.innerHeight * 0.52);
    el.style.transform = `translate(${x}px, ${y}px)`;
    document.body.appendChild(el);
    window.addEventListener(
      "pointerdown",
      (event) => {
        const ring = document.createElement("div");
        ring.className = "__tally_click_ring";
        ring.style.left = `${event.clientX}px`;
        ring.style.top = `${event.clientY}px`;
        document.body.appendChild(ring);
        setTimeout(() => ring.remove(), 620);
      },
      true,
    );
    window.__tallyDemoCursor = {
      move: (toX, toY, duration = 650) =>
        new Promise((resolve) => {
          const node = document.getElementById(ID);
          node.style.transition =
            duration > 0 ? `transform ${duration}ms cubic-bezier(.22,.8,.24,1)` : "none";
          requestAnimationFrame(() => {
            node.style.transform = `translate(${toX}px, ${toY}px)`;
            try {
              sessionStorage.setItem(KEY, JSON.stringify({ x: toX, y: toY }));
            } catch {
              // private context
            }
          });
          if (duration <= 0) {
            resolve();
            return;
          }
          setTimeout(resolve, duration + 30);
        }),
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
};

async function moveTo(page, locator, duration = 650) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("cursor target has no bounding box");
  const x = Math.round(box.x + box.width * 0.52);
  const y = Math.round(box.y + box.height * 0.48);
  await page.evaluate(([px, py, ms]) => window.__tallyDemoCursor.move(px, py, ms), [x, y, duration]);
  return { x, y };
}

async function clickAt(page, locator, duration = 620) {
  const { x, y } = await moveTo(page, locator, duration);
  await page.waitForTimeout(240);
  await page.mouse.click(x, y);
}

const browser = await chromium.launch();
let rawVideo;
const marks = {};
let t0 = 0;
const mark = (name) => {
  marks[name] = (Date.now() - t0) / 1000;
  return marks[name];
};
try {
  const loginContext = await browser.newContext({ baseURL: WEB });
  const login = await loginContext.request.post("/api/login", {
    headers: { "sec-fetch-site": "same-origin" },
    data: { email: "demo@tallyline.test", password: "demo-password-4242" },
  });
  if (!login.ok()) throw new Error(`login failed: ${login.status()}`);
  const state = await loginContext.storageState();
  await loginContext.close();

  const size = { width: 1600, height: 900 };
  const context = await browser.newContext({
    baseURL: WEB,
    viewport: size,
    storageState: state,
    deviceScaleFactor: 1,
    colorScheme: "dark",
    reducedMotion: "no-preference",
    recordVideo: { dir: tmp, size },
  });
  await context.addInitScript(CURSOR_SCRIPT);
  const page = await context.newPage();
  t0 = Date.now();

  await page.goto("/board", { waitUntil: "load" });
  await page.waitForSelector("[data-qc-ready]", { timeout: 90_000 });
  mark("boardLoaded");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  await page.waitForTimeout(900);

  // Pan the board to the review column so the whole click target is on screen.
  await page.evaluate(() => {
    const scroller = [...document.querySelectorAll("div")].find(
      (el) => el.scrollWidth > el.clientWidth + 20 && getComputedStyle(el).overflowX !== "visible" && el.querySelector("[data-board-card]"),
    );
    if (scroller) scroller.scrollTo({ left: scroller.scrollWidth, behavior: "smooth" });
  });
  await page.waitForTimeout(1200);

  const reviewedCard = page.getByText("Review queue: show the agent summary above Approve", { exact: true }).first();
  await reviewedCard.waitFor({ state: "visible" });
  await clickAt(page, reviewedCard);
  mark("cardClick");
  await page.waitForURL("**/issues/TLY-1", { timeout: 30_000 });
  await page.waitForSelector("#sessions", { timeout: 30_000 });
  mark("issueLoaded");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(180);

  const showLog = page.getByRole("button", { name: /Show log \(5 entries\)/ });
  if (await showLog.count()) {
    await clickAt(page, showLog.first(), 460);
    mark("logClick");
    await page.waitForTimeout(1250);
  }

  const reviewLink = page.locator('a[href="/review"]').first();
  await reviewLink.waitFor({ state: "visible" });
  await clickAt(page, reviewLink, 520);
  mark("reviewClick");
  await page.waitForURL("**/review", { timeout: 30_000 });
  await page.waitForSelector('[aria-label="Evidence"]', { timeout: 30_000 });
  mark("reviewLoaded");
  await page.evaluate(() => document.fonts.ready);
  await page.getByText("Implemented the review summary panel.", { exact: false }).first().waitFor();
  await page.waitForTimeout(1100);

  const approve = page.getByRole("button", { name: /Approve TLY-1/ }).first();
  await approve.waitFor({ state: "visible" });
  await clickAt(page, approve, 520);
  mark("approveClick");
  await page.waitForTimeout(650);
  mark("approveSettled");
  await page.waitForTimeout(2150);
  mark("end");

  rawVideo = await page.video().path();
  await context.close();
} finally {
  await browser.close();
}

if (!rawVideo) throw new Error("no video recorded");
const mp4 = path.join(out, "product-demo.mp4");
const rawDuration = Number(
  execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", rawVideo], {
    encoding: "utf8",
  }).trim(),
);
const clamp = (value) => Math.max(0, Math.min(rawDuration, value));
// Drop initial load, navigation skeletons, and the post-approve refresh. Keep each click.
const starts = [
  clamp(marks.boardLoaded + 0.12),
  clamp(marks.issueLoaded + 0.22),
  clamp(marks.reviewLoaded + 0.22),
  clamp(marks.approveSettled + 0.05),
];
const ends = [
  clamp(marks.cardClick + 0.03),
  clamp(marks.reviewClick + 0.03),
  clamp(marks.approveClick - 0.05),
  clamp(marks.end - 0.08),
];
console.error("[landing-demo] marks", JSON.stringify(marks));
console.error("[landing-demo] segments", JSON.stringify(starts.map((start, i) => [start, ends[i]])));
const segments = starts
  .map((start, i) => [start, ends[i]])
  .filter(([start, end]) => end > start + 0.05);
if (segments.length !== 4) throw new Error(`expected 4 video segments, got ${segments.length}`);
const filters = segments
  .map(([start, end], i) => `[0:v]trim=start=${start.toFixed(3)}:end=${end.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`)
  .join(";");
const filterComplex =
  `${filters};[v0][v1][v2][v3]concat=n=4:v=1:a=0,fps=30,scale=1600:900:flags=lanczos,format=yuv420p,` +
  `fade=t=in:st=0:d=0.4[out]`;
execFileSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    rawVideo,
    "-filter_complex",
    filterComplex,
    "-map",
    "[out]",
    "-an",
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    "24",
    "-movflags",
    "+faststart",
    mp4,
  ],
  { stdio: ["ignore", "ignore", "inherit"] },
);

const posterPng = path.join(tmp, "poster.png");
execFileSync(
  "ffmpeg",
  ["-y", "-ss", "00:00:07.0", "-i", mp4, "-frames:v", "1", "-vf", "scale=1600:900", posterPng],
  { stdio: "inherit" },
);
const posterWebp = path.join(out, "product-demo-poster.webp");
if (hasMagick) execFileSync("magick", [posterPng, "-quality", "84", posterWebp], { stdio: "inherit" });
else if (hasCwebp) execFileSync("cwebp", ["-quiet", "-q", "84", posterPng, "-o", posterWebp], { stdio: "inherit" });
else throw new Error("need ImageMagick or cwebp for the poster");

console.log(JSON.stringify({ mp4, posterWebp, rawVideo }));
rmSync(tmp, { recursive: true, force: true });
