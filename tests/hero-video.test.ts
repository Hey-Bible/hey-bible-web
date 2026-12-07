import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { syncHeroVideos, type HeroVideo } from "../src/lib/hero-video";
import { publicVideoSize, videoSize } from "../src/lib/mp4";
import { blogSchema } from "../src/lib/blog-schema";

const root = join(import.meta.dirname, "..");

/** A stand-in for a <video>: shown or display:none, and whether play() is allowed. */
function fakeVideo(visible: boolean, { blocked = false } = {}) {
  const video = {
    offsetParent: visible ? ({} as Element) : null,
    paused: true,
    muted: false,
    plays: 0,
    pauses: 0,
    play() {
      video.plays++;
      if (blocked) return Promise.reject(new Error("NotAllowedError"));
      video.paused = false;
      return Promise.resolve();
    },
    pause() {
      video.pauses++;
      video.paused = true;
    },
  };
  return video satisfies HeroVideo;
}

describe("syncHeroVideos", () => {
  it("plays the visible video, muted, and leaves the hidden one alone", () => {
    const shown = fakeVideo(true);
    const hidden = fakeVideo(false);
    syncHeroVideos([shown, hidden], false);
    expect(shown).toMatchObject({ plays: 1, paused: false, muted: true });
    expect(hidden).toMatchObject({ plays: 0, paused: true });
  });

  it("plays nothing for reduced motion, and pauses a loop that was playing", () => {
    const video = fakeVideo(true);
    syncHeroVideos([video], false);
    syncHeroVideos([video], true);
    expect(video).toMatchObject({ plays: 1, pauses: 1, paused: true });
    const still = fakeVideo(true);
    syncHeroVideos([still], true);
    expect(still).toMatchObject({ plays: 0, paused: true });
  });

  it("pauses a video once it is hidden, as when the theme changes", () => {
    const video = fakeVideo(true);
    syncHeroVideos([video], false);
    (video as { offsetParent: Element | null }).offsetParent = null;
    syncHeroVideos([video], false);
    expect(video).toMatchObject({ pauses: 1, paused: true });
  });

  it("does not restart a loop that is already playing", () => {
    const video = fakeVideo(true);
    for (let i = 0; i < 3; i++) syncHeroVideos([video], false);
    expect(video.plays).toBe(1);
  });

  it("keeps the poster quietly when the browser blocks autoplay", async () => {
    const video = fakeVideo(true, { blocked: true });
    expect(() => syncHeroVideos([video], false)).not.toThrow();
    await Promise.resolve();
    expect(video.paused).toBe(true);
  });
});

describe("videoSize", () => {
  it("reads each served loop's pixel size from its file", () => {
    expect(publicVideoSize("/video/og.mp4")).toEqual({ width: 1200, height: 630 });
    expect(publicVideoSize("/video/a-new-look-hero.mp4")).toEqual({ width: 1600, height: 900 });
    expect(publicVideoSize("/video/a-new-look-hero-dark.mp4")).toEqual({ width: 1600, height: 900 });
    expect(publicVideoSize("/video/passages-across-chapters-hero.mp4")).toEqual({ width: 1600, height: 900 });
  });

  it("has no answer for a file without a picture track", () => {
    expect(videoSize(new Uint8Array(64))).toBeUndefined();
    expect(() => publicVideoSize("/img/og-image.png")).toThrow(/no video track/);
  });
});

describe("Blog frontmatter", () => {
  const post = { title: "T", description: "D", pubDate: "2026-11-29" };

  it("takes a hero video with the picture it starts on", () => {
    const parsed = blogSchema.parse({ ...post, heroImage: "/img/a.png", heroVideo: "/video/a.mp4" });
    expect(parsed.heroVideo).toBe("/video/a.mp4");
  });

  it("rejects a hero video without a hero image to be its poster", () => {
    const result = blogSchema.safeParse({ ...post, heroVideo: "/video/a.mp4" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["heroVideo"]);
  });

  it("rejects a night video without the night picture, or without a day video", () => {
    const day = { ...post, heroImage: "/img/a.png", heroVideo: "/video/a.mp4" };
    const noNightImage = blogSchema.safeParse({ ...day, heroVideoDark: "/video/a-dark.mp4" });
    expect(noNightImage.success).toBe(false);
    expect(noNightImage.error?.issues[0].path).toEqual(["heroVideoDark"]);

    const noDayVideo = blogSchema.safeParse({
      ...post,
      heroImage: "/img/a.png",
      heroImageDark: "/img/a-dark.png",
      heroVideoDark: "/video/a-dark.mp4",
    });
    expect(noDayVideo.success).toBe(false);
  });

  it("accepts the new-look post's frontmatter", () => {
    const source = readFileSync(join(root, "src/content/blog/a-new-look.mdx"), "utf-8");
    const frontmatter = source.split("---")[1];
    const data = Object.fromEntries(
      frontmatter
        .trim()
        .split("\n")
        .map((line) => line.match(/^(\w+): (.*)$/)!)
        // Each line is a JSON value (a string or a list), apart from the bare dates
        .map(([, key, value]) => [key, /^\d{4}-\d\d-\d\d$/.test(value) ? value : JSON.parse(value)]),
    );
    const parsed = blogSchema.parse(data);
    expect(parsed.heroVideo).toBe("/video/a-new-look-hero.mp4");
    expect(parsed.heroVideoDark).toBe("/video/a-new-look-hero-dark.mp4");
  });
});
