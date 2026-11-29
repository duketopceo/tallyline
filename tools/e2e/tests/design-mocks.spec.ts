import { expect, test } from "@playwright/test";
import { MOCK_SCREENS } from "../../../apps/web/lib/design-fixtures";

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

for (const vp of VIEWPORTS) {
  test.describe(`design mocks at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const { slug } of MOCK_SCREENS) {
      test(`${slug} renders without document overflow`, async ({ page }) => {
        const res = await page.goto(`/design/mocks/${slug}`);
        expect(res?.status()).toBe(200);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        const overflow = await page.evaluate(() => {
          const el = document.documentElement;
          return { x: el.scrollWidth - el.clientWidth, y: el.scrollHeight - el.clientHeight };
        });
        expect(overflow.x, "horizontal overflow").toBeLessThanOrEqual(0);
        expect(overflow.y, "the app frame owns scrolling, not the document").toBeLessThanOrEqual(0);
        // the frame owns scrolling, so the document check alone cannot see clipped or overflowing content
        const offenders = await page.evaluate(() => {
          const vw = window.innerWidth;
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>("body *")) {
            if (el.closest("[data-scroll-x], nextjs-portal, svg")) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0) continue;
            if (r.right > vw + 1 || r.left < -1) out.push(`${el.tagName} ${el.className.toString().slice(0, 60)} right=${Math.round(r.right)}`);
            else if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible" && el.clientWidth > 0 && !el.matches("a, span, p, h1, h2, dd, dt, label, code, li")) out.push(`${el.tagName} scrollWidth ${el.scrollWidth} > ${el.clientWidth}`);
          }
          return out.slice(0, 5);
        });
        expect(offenders, "elements outside the viewport or overflowing their box").toEqual([]);
      });
    }
  });
}

test("an unknown mock screen is a 404", async ({ page }) => {
  const res = await page.goto("/design/mocks/not-a-screen");
  expect(res?.status()).toBe(404);
});

test("the index lists every screen", async ({ page }) => {
  await page.goto("/design/mocks");
  for (const { slug } of MOCK_SCREENS) {
    await expect(page.locator(`a[href="/design/mocks/${slug}"]`)).toBeVisible();
  }
});
