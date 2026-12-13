import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join } from "path";
import { buildLlmsTxt, buildLlmsFullTxt, mdxToText, type LlmsPost } from "../src/lib/llms";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const blogDir = join(root, "src/content/blog");

/** The published posts, read straight from their frontmatter, newest first. */
function sourcePosts() {
  return readdirSync(blogDir)
    .filter((file) => /\.mdx?$/.test(file))
    .map((file) => {
      const front = readFileSync(join(blogDir, file), "utf-8").split("---")[1];
      const field = (name: string) => front.match(new RegExp(`^${name}:\\s*"?(.*?)"?\\s*$`, "m"))?.[1];
      return {
        slug: file.replace(/\.mdx?$/, ""),
        title: field("title")!,
        pubDate: new Date(field("pubDate")!),
        draft: field("draft") === "true",
      };
    })
    .filter((post) => !post.draft)
    .sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());
}

function post(slug: string, pubDate: string, body = ""): LlmsPost {
  return {
    slug,
    title: `Title ${slug}`,
    description: `About ${slug}`,
    pubDate: new Date(pubDate),
    author: "Hey Bible Team",
    body,
  };
}

describe("llms.txt", () => {
  it("starts with the name and a one-paragraph summary, as the convention asks", () => {
    const text = buildLlmsTxt([]);
    expect(text).toMatch(/^# Hey Bible\n\n> .*AI-powered Bible companion.*\n\n## /);
  });

  it("lists the posts newest first, with absolute links", () => {
    const text = buildLlmsTxt([post("old", "2026-01-01"), post("new", "2026-06-01")]);
    const newer = text.indexOf("[Title new](https://heybible.org/blog/new/)");
    const older = text.indexOf("[Title old](https://heybible.org/blog/old/)");
    expect(newer).toBeGreaterThan(-1);
    expect(older).toBeGreaterThan(newer);
    expect(text).toContain("2026-06-01. About new");
  });

  it("links every resource the issue names", () => {
    const text = buildLlmsTxt([]);
    for (const url of [
      "https://heybible.org/agents/",
      "https://heybible.org/features/",
      "https://heybible.org/download/",
      "https://docs.heybible.app",
      "https://docs.heybible.app/llms.txt",
      "https://raw.githubusercontent.com/Hey-Bible/hey-bible-client/main/openapi.yaml",
      "https://www.npmjs.com/package/@hey-bible/client",
      "https://www.npmjs.com/package/@hey-bible/mcp",
      "https://www.npmjs.com/package/@hey-bible/cli",
      "https://clawhub.ai/hey-bible/skills/hey-bible",
      "https://podcast.heybible.org",
      "https://heybible.org/llms-full.txt",
    ]) {
      expect(text, url).toContain(`(${url})`);
    }
  });
});

describe("mdxToText", () => {
  it("makes site-relative links and images absolute", () => {
    expect(mdxToText("Get it from [the stores](/download) ![x](/img/a.png)")).toBe(
      "Get it from [the stores](https://heybible.org/download) ![x](https://heybible.org/img/a.png)",
    );
  });

  it("names a video by its label instead of leaving the tag", () => {
    expect(
      mdxToText('<video src="/video/a.mp4" autoplay aria-label="An oak in a meadow."></video>'),
    ).toBe("[Video: An oak in a meadow.](https://heybible.org/video/a.mp4)");
  });

  it("names a video whose attributes are spread over several lines", () => {
    const source = [
      "Before.",
      "",
      "<video",
      '  src="/video/a.mp4"',
      "  autoplay",
      '  aria-label="An oak in a meadow."',
      "></video>",
      "",
      "<div",
      '  class="note"',
      ">After.</div>",
    ].join("\n");
    expect(mdxToText(source)).toBe(
      ["Before.", "", "[Video: An oak in a meadow.](https://heybible.org/video/a.mp4)", "", "After."].join("\n"),
    );
  });

  it("doesn't let a stray < in prose reach a later blockquote line", () => {
    const source = ["a <b and c", "", "> John 3:16 • NKJV", "", 'x <word y="z"', "", "> quote"].join("\n");
    expect(mdxToText(source)).toBe(source);
  });

  it("leaves tags and links inside inline code alone", () => {
    expect(mdxToText("Use `<video>` or ``<book> `x` <chapter>``, not <b>bold</b>, and `[x](/kept)`.")).toBe(
      "Use `<video>` or ``<book> `x` <chapter>``, not bold, and `[x](/kept)`.",
    );
  });

  it("drops MDX imports and markup, but leaves code blocks as written", () => {
    const source = [
      'import Thing from "../components/Thing.astro";',
      "",
      "<div>Hello</div>",
      "",
      "```bash",
      "export HEY_BIBLE_API_KEY=your_api_key_here",
      "echo <not-a-tag> [x](/kept)",
      "```",
    ].join("\n");
    expect(mdxToText(source)).toBe(
      ["Hello", "", "```bash", "export HEY_BIBLE_API_KEY=your_api_key_here", "echo <not-a-tag> [x](/kept)", "```"].join("\n"),
    );
  });

  it("puts every post in llms-full.txt, newest first, with its URL", () => {
    const text = buildLlmsFullTxt([post("old", "2026-01-01", "Old body."), post("new", "2026-06-01", "New body.")]);
    expect(text.indexOf("# Title new")).toBeLessThan(text.indexOf("# Title old"));
    expect(text).toContain("URL: https://heybible.org/blog/new/");
    expect(text).toContain("New body.");
    expect(text).toContain("Old body.");
  });
});

describe("Built llms.txt and llms-full.txt", () => {
  const newest = sourcePosts()[0];

  it("builds /llms.txt with the newest blog post listed first", () => {
    const file = join(dist, "llms.txt");
    expect(existsSync(file), "dist/llms.txt should exist").toBe(true);
    const text = readFileSync(file, "utf-8");
    const blog = text.slice(text.indexOf("## Blog"));
    const firstPost = blog.match(/^- \[(.*?)\]\((.*?)\)/m);
    expect(firstPost?.[1]).toBe(newest.title);
    expect(firstPost?.[2]).toBe(`https://heybible.org/blog/${newest.slug}/`);
    for (const { title } of sourcePosts()) expect(blog).toContain(`[${title}]`);
  });

  it("builds /llms-full.txt with every post's text and no leftover video tags", () => {
    const file = join(dist, "llms-full.txt");
    expect(existsSync(file), "dist/llms-full.txt should exist").toBe(true);
    const text = readFileSync(file, "utf-8");
    expect(text).toMatch(new RegExp(`---\\n\\n# ${newest.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n`));
    expect(text).toContain(`URL: https://heybible.org/blog/${newest.slug}/`);
    for (const { title } of sourcePosts()) expect(text).toContain(`# ${title}`);
    expect(text).not.toContain("<video");
    expect(text).not.toContain("](/");
  });
});
