import { test, expect, type Page, type Request } from "@playwright/test";
import { gunzipSync } from "zlib";

// posthog-js starts only on heybible.org (src/lib/analytics.ts). The preview
// server runs on localhost, where it must stay quiet. To see it start, the
// tests below also serve the built site as https://heybible.org, by routing
// that host to the preview server, and answer /ingest themselves in place of
// the Worker.

// Whatever slips past page.route must not reach the live site, whose Worker
// would pass it on to the real PostHog project, or PostHog itself
test.use({
  launchOptions: {
    args: ["--host-resolver-rules=MAP heybible.org ~NOTFOUND, MAP *.posthog.com ~NOTFOUND"],
  },
});

interface CapturedEvent {
  event: string;
  properties: Record<string, unknown>;
}

/** The events in a request posthog-js sent to /ingest, whatever its encoding. */
function eventsIn(request: Request): CapturedEvent[] {
  const url = new URL(request.url());
  const body = request.postDataBuffer();
  if (!body || !/^\/ingest\/(e|i\/v0\/e)\//.test(url.pathname)) return [];
  let json: string;
  if (body[0] === 0x1f && body[1] === 0x8b) {
    json = gunzipSync(body).toString("utf-8");
  } else if (url.searchParams.get("compression") === "base64") {
    // A form's data field, or for a beacon the bare base64
    const text = body.toString("utf-8");
    const data = text.startsWith("data=") ? new URLSearchParams(text).get("data")! : text;
    json = Buffer.from(data, "base64").toString("utf-8");
  } else {
    json = body.toString("utf-8");
  }
  // A batch is { api_key, batch: [...] }; a single event is the event itself
  const parsed = JSON.parse(json);
  return parsed.batch ?? (Array.isArray(parsed) ? parsed : [parsed]);
}

/** Serves the preview build as https://heybible.org and keeps what is sent to /ingest. */
async function serveAsHeyBible(page: Page, baseURL: string): Promise<Request[]> {
  // posthog-js drops events from a browser that looks automated, as a bot
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
    Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined });
    // Playwright can neither answer nor read a beacon, so send it as a fetch
    navigator.sendBeacon = (url, data) => {
      fetch(url, { method: "POST", body: data, keepalive: true });
      return true;
    };
  });
  // Kept as they are sent, not in the route below, which can miss a request
  // sent as a page unloads
  const ingest: Request[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname === "heybible.org" && url.pathname.startsWith("/ingest/")) ingest.push(request);
  });
  await page.route("https://heybible.org/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/ingest/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
    const response = await route.fetch({ url: new URL(url.pathname + url.search, baseURL).toString() });
    return route.fulfill({ response });
  });
  return ingest;
}

test.describe("Analytics", () => {
  test("sends nothing and loads no PostHog code from localhost", async ({ page }) => {
    const sent: string[] = [];
    const scripts: Promise<string>[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/ingest") || url.hostname.endsWith("posthog.com")) sent.push(request.url());
    });
    page.on("response", (response) => {
      const fromSite = new URL(response.url()).hostname === "localhost";
      if (fromSite && response.request().resourceType() === "script" && response.ok()) scripts.push(response.text());
    });

    await page.goto("/");
    await page.click('a[href="/features"]');
    await expect(page).toHaveURL(/features/);
    await page.waitForLoadState("networkidle");

    expect(sent).toEqual([]);
    expect(scripts.length).toBeGreaterThan(0);
    // posthog-js names its own default API host; the script that starts it does not
    for (const script of await Promise.all(scripts)) expect(script).not.toContain("i.posthog.com");
  });

  test.describe("on heybible.org", () => {
    test.use({
      // Not "HeadlessChrome", which posthog-js takes for a bot
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36",
    });

    // A page can still be fetching through the route when its test ends
    test.afterEach(async ({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

    test("sends a page view for each page, through /ingest", async ({ page, baseURL }) => {
      const ingest = await serveAsHeyBible(page, baseURL!);
      const pageviews = () => ingest.flatMap(eventsIn).filter(({ event }) => event === "$pageview");

      await page.goto("https://heybible.org/");
      await expect.poll(() => pageviews().length).toBe(1);

      await page.click('a[href="/features"]');
      await expect(page).toHaveURL(/^https:\/\/heybible\.org\/features/);
      await expect.poll(() => pageviews().map(({ properties }) => properties.$pathname)).toEqual(["/", "/features"]);
    });

    test("sends a page leave as the visitor leaves", async ({ page, baseURL }) => {
      const ingest = await serveAsHeyBible(page, baseURL!);
      const events = () => ingest.flatMap(eventsIn).map(({ event }) => event);

      await page.goto("https://heybible.org/");
      await expect.poll(events).toContain("$pageview");

      // What the browser fires on leaving a page; firing it here keeps the
      // page, so the beacon it sends can be read
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
      await expect.poll(events).toContain("$pageleave");
    });

    test("sends anonymous, cookieless events and keeps nothing in the browser", async ({ page, baseURL, context }) => {
      const ingest = await serveAsHeyBible(page, baseURL!);

      await page.goto("https://heybible.org/");
      await expect.poll(() => ingest.flatMap(eventsIn).map(({ event }) => event)).toContain("$pageview");

      for (const { properties } of ingest.flatMap(eventsIn)) {
        // PostHog's servers work out who is who, from a hash that changes daily
        expect(properties.distinct_id).toBe("$posthog_cookieless");
        expect(properties.$cookieless_mode).toBe(true);
        expect(properties.$process_person_profile).toBe(false);
      }

      // The site reads no feature flags, so it never asks PostHog to evaluate them.
      // posthog-js would ask a few milliseconds after its remote config arrives.
      const paths = () => ingest.map((request) => new URL(request.url()).pathname);
      await expect.poll(paths).toContainEqual(expect.stringMatching(/^\/ingest\/array\/.+\/config$/));
      await page.waitForTimeout(1000);
      expect(paths().filter((path) => path.startsWith("/ingest/flags"))).toEqual([]);

      expect(await context.cookies()).toEqual([]);
      const stored = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
      expect(stored.filter((key) => /ph_|posthog/i.test(key))).toEqual([]);
    });
  });
});
