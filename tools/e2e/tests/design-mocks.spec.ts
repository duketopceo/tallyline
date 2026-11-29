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
    await expect(page.getByRole("link", { name: new RegExp(slug) }).first()).toBeVisible();
  }
});
