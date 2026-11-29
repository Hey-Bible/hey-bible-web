import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { APP_STORE_URL, PLAY_STORE_URL, WEB_APP_URL, storeFor } from "../src/lib/stores";

const dist = join(import.meta.dirname, "..", "dist");

const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  ipadOld:
    "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  // iPadOS 13+ in its default desktop mode looks like a Mac.
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  xInAppIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/11.20",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("storeFor", () => {
  it("sends iPhones and iPads to the App Store", () => {
    expect(storeFor(UA.iphone)).toBe("ios");
    expect(storeFor(UA.ipadOld)).toBe("ios");
    expect(storeFor(UA.xInAppIos)).toBe("ios");
  });

  it("treats a touch-screen Mac as an iPad", () => {
    expect(storeFor(UA.mac, 5)).toBe("ios");
  });

  it("sends Android phones to Google Play", () => {
    expect(storeFor(UA.android, 5)).toBe("android");
  });

  it("leaves computers on the page", () => {
    expect(storeFor(UA.mac, 0)).toBeNull();
    expect(storeFor(UA.windows, 0)).toBeNull();
  });
});

describe("/download page (build output)", () => {
  const page = join(dist, "download", "index.html");

  it("is built", () => {
    expect(existsSync(page)).toBe(true);
  });

  it("links both stores and the web app", () => {
    const html = readFileSync(page, "utf-8");
    expect(html).toContain(`href="${APP_STORE_URL}"`);
    expect(html).toContain(`href="${PLAY_STORE_URL}"`);
    expect(html).toContain(`href="${WEB_APP_URL}"`);
    expect(html).toContain("<title>Download Hey Bible</title>");
  });

  it("is noindex, since Google's phone crawler follows the redirect", () => {
    const html = readFileSync(page, "utf-8");
    expect(html).toContain('name="robots" content="noindex"');
  });

  it("is left out of the sitemap, since it is noindex", () => {
    const sitemaps = readdirSync(dist).filter((f) => /^sitemap-\d+\.xml$/.test(f));
    expect(sitemaps.length).toBeGreaterThan(0);
    const xml = sitemaps.map((f) => readFileSync(join(dist, f), "utf-8")).join("");
    expect(xml).toContain("<loc>https://heybible.org/</loc>");
    expect(xml).not.toContain("/download");
  });

  it("styles the redirect note with text-soft and offers the buttons as a fallback", () => {
    const html = readFileSync(page, "utf-8");
    const note = html.match(/<p[^>]*data-redirect-note[^>]*>([\s\S]*?)<\/p>/);
    expect(note).not.toBeNull();
    expect(note![0]).toContain("text-soft");
    expect(note![0]).not.toMatch(/opacity-\d/);
    expect(note![1]).toContain("tap a button below");
  });

  it("ships the redirect script with both store links and the ?stay escape", () => {
    const assets = join(dist, "_astro");
    const js = readdirSync(assets)
      .filter((f) => f.endsWith(".js"))
      .map((f) => readFileSync(join(assets, f), "utf-8"))
      .concat(readFileSync(page, "utf-8"))
      .find((src) => src.includes("location.replace") && src.includes(APP_STORE_URL));
    expect(js, "a script that redirects to the stores").toBeDefined();
    expect(js).toContain(PLAY_STORE_URL);
    expect(js).toContain("stay");
    // Redirecting before `load` cancels the CSS and images, leaving the tab
    // the store app opened from unstyled.
    expect(js).toMatch(/addEventListener\(\s*["']load["']/);
    // ...but a stalled request (Google Fonts) must not hold the redirect forever.
    expect(js).toMatch(/setTimeout\(\s*\w+\s*,\s*2e3|setTimeout\(\s*\w+\s*,\s*2000/);
  });

  it("loads Google Fonts without blocking, so a stalled fonts request can't stop the redirect script", () => {
    // A render-blocking stylesheet holds back the parser and every script after
    // it, so the 2 s cap would never start while fonts.googleapis.com hangs.
    const html = readFileSync(page, "utf-8");
    const head = html.slice(0, html.indexOf("</head>")).replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
    const fonts = head.match(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/g);
    expect(fonts).toHaveLength(1);
    expect(fonts![0]).toContain('media="print"');
    expect(fonts![0]).toContain("onload=");
  });

  it("keeps Google Fonts as a normal stylesheet on other pages", () => {
    const html = readFileSync(join(dist, "index.html"), "utf-8");
    const fonts = html.match(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/g);
    expect(fonts).toHaveLength(1);
    expect(fonts![0]).not.toContain('media="print"');
  });

  it("is linked from the footer", () => {
    const html = readFileSync(join(dist, "index.html"), "utf-8");
    expect(html).toContain('href="/download"');
  });
});
