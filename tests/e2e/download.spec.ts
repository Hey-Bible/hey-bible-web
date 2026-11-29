import { test, expect } from "@playwright/test";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

test.describe("/download", () => {
  test.use({ userAgent: IPHONE_UA });

  test("sends a phone to its store within about 2 s even when Google Fonts never answers", async ({ page }) => {
    // Hang every Google Fonts request, and stop the store navigation at the network.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, () => {});
    let storeAt = 0;
    await page.route(/apps\.apple\.com/, (route) => {
      storeAt ||= Date.now();
      return route.fulfill({ status: 204 });
    });

    const start = Date.now();
    await page.goto("/download", { waitUntil: "commit" });
    await expect.poll(() => storeAt, { timeout: 5000 }).toBeGreaterThan(0);
    expect(storeAt - start).toBeLessThan(3000);
  });
});
