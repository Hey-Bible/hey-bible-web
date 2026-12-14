import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { POSTHOG_CONFIG, POSTHOG_KEY, PRODUCTION_HOST, shouldCapture, startAnalytics } from "../src/lib/analytics";

const root = join(import.meta.dirname, "..");

function fakePostHog() {
  const posthog = { init: vi.fn() };
  const load = vi.fn(async () => ({ default: posthog }));
  return { posthog, load };
}

describe("shouldCapture", () => {
  it("captures on heybible.org", () => {
    expect(PRODUCTION_HOST).toBe("heybible.org");
    expect(shouldCapture("heybible.org")).toBe(true);
  });

  it("sends nothing from local servers, Workers preview URLs or other hosts", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "hey-bible-web.bobbyg603.workers.dev",
      "abc123-hey-bible-web.bobbyg603.workers.dev",
      "www.heybible.org",
      "heybible.org.evil.example",
      "heybible.app",
    ]) {
      expect(shouldCapture(host), host).toBe(false);
    }
  });
});

describe("startAnalytics", () => {
  it("starts PostHog with the project key on heybible.org", async () => {
    const { posthog, load } = fakePostHog();
    await expect(startAnalytics("heybible.org", load)).resolves.toBe(true);
    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.init).toHaveBeenCalledWith(POSTHOG_KEY, POSTHOG_CONFIG);
  });

  it("resolves to false, not a rejection, when posthog-js fails to load", async () => {
    const load = vi.fn(async () => {
      throw new TypeError("Failed to fetch dynamically imported module");
    });
    await expect(startAnalytics(PRODUCTION_HOST, load)).resolves.toBe(false);
    expect(load).toHaveBeenCalledOnce();
  });

  it("does not even load posthog-js on another host", async () => {
    const { posthog, load } = fakePostHog();
    await expect(startAnalytics("localhost", load)).resolves.toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(posthog.init).not.toHaveBeenCalled();
  });
});

describe("PostHog config", () => {
  it("uses the Hey Bible project's public key", () => {
    expect(POSTHOG_KEY).toBe("phc_Aw3Xr2sR8jCB7BNQKX8eaazkbciVCXgvMFSkAnFX4Nj6");
  });

  it("is cookieless and never makes person profiles", () => {
    expect(POSTHOG_CONFIG.cookieless_mode).toBe("always");
    expect(POSTHOG_CONFIG.person_profiles).toBe("never");
  });

  it("sends events through the site's own /ingest proxy, with PostHog's US app for links back", () => {
    expect(POSTHOG_CONFIG.api_host).toBe("/ingest");
    expect(POSTHOG_CONFIG.ui_host).toBe("https://us.posthog.com");
  });

  it("captures page views, page leaves and clicks", () => {
    expect(POSTHOG_CONFIG.capture_pageview).toBe("history_change");
    expect(POSTHOG_CONFIG.capture_pageleave).toBe(true);
    expect(POSTHOG_CONFIG.autocapture).toBe(true);
  });

  it("keeps session replay, surveys, heatmaps and feature flags off", () => {
    expect(POSTHOG_CONFIG.disable_session_recording).toBe(true);
    expect(POSTHOG_CONFIG.disable_surveys).toBe(true);
    expect(POSTHOG_CONFIG.capture_heatmaps).toBe(false);
    expect(POSTHOG_CONFIG.capture_dead_clicks).toBe(false);
    expect(POSTHOG_CONFIG.advanced_disable_feature_flags).toBe(true);
  });

  it("is never told who a visitor is", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? files(path) : [path];
      });
    for (const file of [...files(join(root, "src")), ...files(join(root, "worker"))]) {
      const text = readFileSync(file, "utf-8");
      expect(text, file).not.toMatch(/\.(identify|alias)\(/);
    }
  });
});
