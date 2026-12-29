import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { assertSafeTestEnv } from "../../../apps/api/test/db-guard.js";

// R10 web-vitals gate (#37): LCP < 1.5s, INP < 200ms, CLS < 0.05, measured
// against a real browser on the seeded 10k-issue workspace. Run against a
// production build for honest numbers:
//
//   DATABASE_URL=...tallyline_perf E2E_WEB_PORT=3105 E2E_API_PORT=4000 \
//     playwright test tests/perf.spec.ts
//
// The spec mints its own session into the `seed` workspace (same direct-pg
// pattern as global-setup) so it doesn't disturb the suite's e2e user.
//
// Headless Chromium on this platform emits no `largest-contentful-paint`
// entries, so the LCP budget is asserted on `settled`: the timestamp of the
// first painted frame after the app has hydrated AND finished its network
// work. LCP is the paint time of the largest element; an element can only be
// painted once data has arrived, so settled >= LCP — passing it passes LCP.

assertSafeTestEnv();
// no default: DATABASE_URL must be set explicitly (and not the dev stack)
const DB = process.env.DATABASE_URL!;

const BUDGETS = { lcp: 1500, inp: 200, cls: 0.05 };
const PAGES = ["/issues", "/board", "/insights", "/roadmap"] as const;

interface Vitals {
  lcp: number; // real LCP if the platform emits it, else 0
  fcp: number;
  settled: number; // first painted frame after hydration + network idle
  cls: number;
  inp: number;
  inpSamples: number; // event-timing + first-input entries observed
}

async function sessionCookie(): Promise<{
  name: string;
  value: string;
  domain: string;
  path: string;
} | null> {
  const pool = new pg.Pool({ connectionString: DB });
  try {
    const ws = await pool.query(
      "SELECT id FROM workspaces WHERE slug = 'seed' LIMIT 1",
    );
    if (ws.rows.length === 0) return null;
    const user = await pool.query(
      "SELECT u.id FROM users u JOIN workspace_members m ON m.user_id = u.id WHERE m.workspace_id = $1 LIMIT 1",
      [ws.rows[0].id],
    );
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await pool.query(
      "INSERT INTO sessions (workspace_id, user_id, token_hash, expires_at) VALUES ($1,$2,$3, now() + interval '1 hour')",
      [ws.rows[0].id, user.rows[0].id, tokenHash],
    );
    const host = new URL(process.env.E2E_WEB_PORT ? `http://localhost:${process.env.E2E_WEB_PORT}` : "http://localhost:3100").hostname;
    return { name: "tly_session", value: token, domain: host, path: "/" };
  } finally {
    await pool.end();
  }
}

async function measure(
  page: import("@playwright/test").Page,
  path: string,
): Promise<Vitals> {
  await page.addInitScript(() => {
    const state = window as unknown as {
      __vitals: Vitals;
      __pending: number;
      __lastActivity: number;
    };
    state.__vitals = {
      lcp: 0,
      fcp: 0,
      settled: 0,
      cls: 0,
      inp: 0,
      inpSamples: 0,
    };
    // The live event stream (EventSource) is one long-lived connection, so
    // `networkidle` never fires on this app. Count ordinary fetch/XHR instead:
    // SSE is excluded, so "quiet" means the data queries have resolved.
    state.__pending = 0;
    state.__lastActivity = performance.now();
    const origFetch = window.fetch.bind(window);
    window.fetch = (...args) => {
      state.__pending += 1;
      state.__lastActivity = performance.now();
      return origFetch(...args).finally(() => {
        state.__pending -= 1;
        state.__lastActivity = performance.now();
      });
    };
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, ...args: Parameters<XMLHttpRequest["send"]>) {
      state.__pending += 1;
      state.__lastActivity = performance.now();
      this.addEventListener(
        "loadend",
        () => {
          state.__pending -= 1;
          state.__lastActivity = performance.now();
        },
        { once: true },
      );
      return origSend.apply(this, args);
    };
    const track = () => {
      const w = (window as unknown as { __vitals: Vitals }).__vitals;
      const lcp = performance.getEntriesByType(
        "largest-contentful-paint",
      ) as PerformanceEntry[];
      if (lcp.at(-1)) w.lcp = lcp.at(-1)!.startTime;
      const paint = performance.getEntriesByType("paint");
      const fcp = paint.find((e) => e.name === "first-contentful-paint");
      if (fcp) w.fcp = fcp.startTime;
      requestAnimationFrame(track);
    };
    requestAnimationFrame(track);
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const ls = e as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!ls.hadRecentInput) {
          (window as unknown as { __vitals: Vitals }).__vitals.cls += ls.value;
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
    // `event` needs >=16ms durations; `first-input` fires on any duration —
    // together they guarantee a sample from even a fast interaction
    new PerformanceObserver((list) => {
      const w = (window as unknown as { __vitals: Vitals }).__vitals;
      for (const e of list.getEntries()) {
        w.inp = Math.max(
          w.inp,
          (e as PerformanceEntry & { duration: number }).duration,
        );
        w.inpSamples++;
      }
    }).observe({
      type: "event",
      buffered: true,
      durationThreshold: 16,
    } as PerformanceObserverInit);
    new PerformanceObserver((list) => {
      const w = (window as unknown as { __vitals: Vitals }).__vitals;
      for (const e of list.getEntries()) {
        w.inp = Math.max(
          w.inp,
          (e as PerformanceEntry & { duration: number }).duration,
        );
        w.inpSamples++;
      }
    }).observe({ type: "first-input", buffered: true });
  });
  await page.goto(path);
  await page.waitForLoadState("load");
  // hydration marker used by every other spec in the suite
  await page.waitForSelector("[data-qc-ready]", { timeout: 15_000 });
  // settle: ordinary fetches resolved and 500ms quiet (the event stream is
  // excluded), fonts ready, then one painted frame — this is the honest LCP
  // bound (largest element can only paint after data lands)
  await page.waitForFunction(
    () => {
      const state = window as unknown as { __pending: number; __lastActivity: number };
      return state.__pending === 0 && performance.now() - state.__lastActivity >= 500;
    },
    undefined,
    { timeout: 15_000, polling: 50 },
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const settled = await page.evaluate(
    () =>
      new Promise<number>((r) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => r(performance.now())),
        ),
      ),
  );
  // j/k is the primary interaction; a click on main guarantees an
  // event-timing/first-input sample on pages with no row focus
  await page.keyboard.press("j");
  await page.keyboard.press("k");
  await page.locator("main").click({ position: { x: 8, y: 8 } });
  await page.waitForTimeout(300);
  const v = await page.evaluate(
    () => (window as unknown as { __vitals: Vitals }).__vitals,
  );
  v.settled = settled;
  return v;
}

test.describe("R10 web vitals on 10k-issue workspace", () => {
  test("perf budgets", async ({ browser }) => {
    const cookie = await sessionCookie();
    test.skip(
      !cookie,
      "no `seed` workspace — run apps/api/scripts/seed.ts against DATABASE_URL first",
    );
    const ctx = await browser.newContext();
    await ctx.addCookies([cookie!]);
    const page = await ctx.newPage();

    const rows: [string, Vitals][] = [];
    for (const p of PAGES) {
      rows.push([p, await measure(page, p)]);
    }
    await ctx.close();

    for (const [path, v] of rows) {
      const reported = v.lcp > 0 ? `lcp ${v.lcp.toFixed(0)}ms` : `settled ${v.settled.toFixed(0)}ms (LCP bound)`;
      console.log(
        `${path.padEnd(10)} ${reported} · fcp ${v.fcp.toFixed(0)}ms · inp ${v.inp.toFixed(0)}ms (${v.inpSamples} samples) · cls ${v.cls.toFixed(3)}`,
      );
      // settled >= LCP: it waits for hydration + data + a painted frame
      expect(v.settled, `${path} load`).toBeLessThan(BUDGETS.lcp);
      if (v.lcp > 0) {
        expect(v.lcp, `${path} LCP`).toBeLessThan(BUDGETS.lcp);
      }
      // an unmeasured INP is a failure, not a pass — the interaction ran,
      // so the platform must have produced at least one timing entry
      expect(v.inpSamples, `${path} INP samples`).toBeGreaterThan(0);
      expect(v.inp, `${path} INP`).toBeLessThan(BUDGETS.inp);
      expect(v.cls, `${path} CLS`).toBeLessThan(BUDGETS.cls);
    }
  });
});
