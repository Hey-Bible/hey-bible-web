import { describe, it, expect } from "vitest";
import { readFileSync, existsSync, readdirSync } from "fs";
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { join } from "path";
import { blogSchema } from "../src/lib/blog-schema";
import { feedItems as selectFeedItems } from "../src/lib/feed";
import { SOCIAL_PROFILES, GITHUB_URL } from "../src/lib/social";

const dist = join(import.meta.dirname, "..", "dist");

function readPage(path: string): string {
  const file = join(dist, path);
  return readFileSync(file, "utf-8");
}

describe("Static build output", () => {
  it("generates all expected pages", () => {
    const pages = [
      "index.html",
      "about/index.html",
      "download/index.html",
      "account/index.html",
      "privacy/index.html",
      "terms/index.html",
      "features/index.html",
      "agents/index.html",
      "blog/index.html",
      "blog/welcome/index.html",
      "blog/the-bible-for-ai-agents/index.html",
      "blog/give-your-agent-a-bible/index.html",
      "blog/creative-use-cases-hey-bible-skill-cli/index.html",
      "blog/behind-the-scenes-season-2/index.html",
      "blog/new-translations/index.html",
      "blog/newest-bible-translations/index.html",
      "blog/tag/guide/index.html",
      "blog/tag/podcast/index.html",
      "blog/tag/update/index.html",
      "blog/tag/tutorial/index.html",
      "blog/tag/agents/index.html",
      "blog/tag/developers/index.html",
      "404.html",
    ];

    for (const page of pages) {
      expect(existsSync(join(dist, page)), `${page} should exist`).toBe(true);
    }
  });

  describe("404 page", () => {
    it("says the page wasn't found and links home", () => {
      const html = readPage("404.html");
      expect(html).toContain("<title>Page not found | Hey Bible</title>");
      expect(html).toMatch(/<h1[^>]*>Page not found<\/h1>/);
      expect(html).toMatch(/<a href="\/"[^>]*class="login-button[^"]*"[^>]*>Home<\/a>/);
      expect(html).toMatch(/<a href="\/blog"[^>]*class="login-button[^"]*"[^>]*>Blog<\/a>/);
      expect(html).toContain('data-sticker="sheep"');
    });

    it("is kept out of search results", () => {
      expect(readPage("404.html")).toMatch(/<meta name="robots" content="noindex/);
    });

    it("names no canonical URL, since it is served at every unknown path", () => {
      const html = readPage("404.html");
      expect(html).not.toContain('rel="canonical"');
      expect(html).not.toContain('property="og:url"');
    });
  });

  describe("Wrangler config", () => {
    it("serves the 404 page for unknown paths", () => {
      const config = readFileSync(join(import.meta.dirname, "..", "wrangler.jsonc"), "utf-8");
      expect(config).toMatch(/"not_found_handling":\s*"404-page"/);
    });
  });

  describe("CharityBanner", () => {
    it("renders expected text on homepage", () => {
      const html = readPage("index.html");
      expect(html).toContain("All proceeds support local churches and food banks");
    });
  });

  describe("Header", () => {
    it("includes nav links and login button", () => {
      const html = readPage("index.html");
      expect(html).toContain("Features");
      expect(html).toContain("Blog");
      expect(html).toContain("Login");
      expect(html).toContain("heybible.app");
    });
  });

  describe("Footer", () => {
    it("renders all links", () => {
      const html = readPage("index.html");
      expect(html).toContain("About");
      expect(html).toContain("Privacy");
      expect(html).toContain("Support");
      expect(html).toContain("Terms");
      expect(html).toContain("Working Dev");
    });

    it("has no fixed positioning", () => {
      const html = readPage("index.html");
      expect(html).not.toContain("position: fixed");
      expect(html).not.toContain("position:fixed");
    });
  });

  describe("Social links (Issue #54)", () => {
    const EXPECTED = [
      "https://www.youtube.com/@heybibleapp",
      "https://www.tiktok.com/@heybibleapp",
      "https://www.threads.com/@heybibleapp",
      "https://instagram.com/heybibleapp",
      "https://www.facebook.com/heybibleapp/",
      "https://x.com/heybibleapp",
      "https://open.spotify.com/show/6JgfHjRJOmbDLK0gIszuHn",
    ];

    const footer = (html: string) => html.slice(html.lastIndexOf("<footer"));
    const socialHrefs = (html: string) =>
      [...html.matchAll(/<a href="([^"]+)"[^>]*class="social-link"/g)].map((m) => m[1]);

    it("keeps all seven profiles in one shared list", () => {
      expect(SOCIAL_PROFILES.map((p) => p.url)).toEqual(EXPECTED);
    });

    it("links all seven profiles in the site-wide footer on every page", () => {
      for (const page of ["index.html", "about/index.html", "blog/index.html", "blog/welcome/index.html", "404.html"]) {
        expect(socialHrefs(footer(readPage(page))), page).toEqual(EXPECTED);
      }
    });

    it("opens each profile in a new tab with a label that names the network", () => {
      const html = footer(readPage("index.html"));
      for (const { label, url } of SOCIAL_PROFILES) {
        const link = html.match(new RegExp(`<a href="${url.replace(/[.?/]/g, "\\$&")}"[^>]*>`))?.[0];
        expect(link, url).toBeTruthy();
        expect(link).toContain('target="_blank"');
        expect(link).toContain('rel="noopener noreferrer"');
        expect(link).toContain(`aria-label="Hey Bible on ${label}"`);
      }
    });

    it("draws each profile as a sticker, not a stock brand icon", () => {
      const html = footer(readPage("index.html"));
      expect((html.match(/<span class="sticker-art"[^>]*aria-hidden="true"/g) || []).length).toBe(7);
      expect(html).not.toContain("brands-solid.svg");
    });

    it("links the seven profiles and GitHub on /about", () => {
      const html = readPage("about/index.html");
      const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
      expect(socialHrefs(main)).toEqual([...EXPECTED, GITHUB_URL]);
    });

    it("links the seven profiles in the footer of every blog post", () => {
      for (const post of ["welcome", "a-new-look", "meet-moses", "passages-across-chapters"]) {
        const html = readPage(`blog/${post}/index.html`);
        const article = html.slice(html.indexOf("<article"), html.indexOf("</article>"));
        expect(article, post).toContain("Follow Hey Bible");
        expect(socialHrefs(article), post).toEqual(EXPECTED);
      }
    });

    it("names the profiles as sameAs in the homepage JSON-LD", () => {
      const json = readPage("index.html").match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1];
      expect(json).toBeTruthy();
      expect(JSON.parse(json!).sameAs).toEqual(EXPECTED);
    });
  });

  describe("FeatureCard (Features page)", () => {
    it("renders all 7 features", () => {
      const html = readPage("features/index.html");
      const featureTitles = [
        "Search &amp; Favorites",
        "Personal Notes",
        "AI Chat",
        "iOS Widget",
        "Verse Art",
        "Sharing",
        "Multiple Translations",
      ];
      for (const title of featureTitles) {
        expect(html, `should contain "${title}"`).toContain(title);
      }
    });

    it("shows each feature with a screenshot in the new look that is in the build", () => {
      const html = readPage("features/index.html");
      const screenshots = [...html.matchAll(/data-screenshot="([^"]+)"/g)].map((match) => match[1]);
      expect(screenshots).toHaveLength(7);
      for (const screenshot of screenshots) {
        // The old-look files were numbered: 2-search.webp, 9-widget.webp
        expect(screenshot).toMatch(/^\/img\/screenshots\/[a-z-]+\.webp$/);
        expect(html).toContain(`src="${screenshot}"`);
        expect(existsSync(join(dist, screenshot)), screenshot).toBe(true);
      }
      expect(existsSync(join(dist, "img/screenshots/2-search.webp"))).toBe(false);
    });

    it("lets a screenshot fill its card, and sizes the opened one by the window", () => {
      const html = readPage("features/index.html");
      const pictures = [...html.matchAll(/<img[^>]*alt="[^"]* screenshot"[^>]*>/g)].map((match) => match[0]);
      expect(pictures).toHaveLength(7);
      for (const picture of pictures) {
        expect(picture).toContain("w-full");
        expect(picture).not.toMatch(/max-h-\[/);
        // Its shape is known before it loads, so the row of cards does not jump
        expect(picture).toMatch(/width="990"[^>]*height="2151"/);
      }
      // The opened picture used to sit in a 320px card at 60% of the window's height
      const opened = html.match(/<img[^>]*id="feature-lightbox-img"[^>]*>/)![0];
      expect(opened).toContain("feature-lightbox-img");
      expect(opened).not.toContain("60vh");
      expect(html).not.toContain("width: 320px; max-width: 90vw");
      const lightbox = readFileSync(join(import.meta.dirname, "..", "src/components/FeatureLightbox.astro"), "utf-8");
      expect(lightbox).toMatch(/\.feature-lightbox-img \{[^}]*max-height: min\(calc\(100dvh - 15rem\), 956px\)/);
    });

    it("has CTA with app store buttons", () => {
      const html = readPage("features/index.html");
      expect(html).toContain("Ready to get started?");
      expect(html).toContain("app-store.svg");
      expect(html).toContain("play-store.svg");
    });

    it("uses a features-specific Open Graph image", () => {
      const html = readPage("features/index.html");
      expect(html).toContain('property="og:image" content="https://heybible.org/img/og-features.png"');
      expect(html).toContain('name="twitter:image" content="https://heybible.org/img/og-features.png"');
      // Asset must ship with the build
      expect(existsSync(join(dist, "img/og-features.png"))).toBe(true);
    });

    it("describes the features share image as 1200 by 630", () => {
      const html = readPage("features/index.html");
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
    });
  });

  describe("Blog", () => {
    it("blog index lists seed post", () => {
      const html = readPage("blog/index.html");
      expect(html).toContain("Welcome to the Hey Bible Blog");
    });

    it("seed post page renders", () => {
      const html = readPage("blog/welcome/index.html");
      expect(html).toContain("Welcome to the Hey Bible Blog");
      expect(html).toContain("Hey Bible Team");
    });

    it("tag page renders for Update tag", () => {
      const html = readPage("blog/tag/update/index.html");
      expect(html).toContain("Update");
    });
  });

  describe("RSS feed", () => {
    const blogDir = join(import.meta.dirname, "..", "src", "content", "blog");
    // The posts as written, read straight from their frontmatter.
    const posts = readdirSync(blogDir)
      .filter((file) => /\.mdx?$/.test(file))
      .map((file) => {
        const source = readFileSync(join(blogDir, file), "utf-8");
        const frontmatter = source.match(/^---\n([\s\S]*?)\n---/)![1];
        const field = (name: string) =>
          frontmatter.match(new RegExp(`^${name}:\\s*"?(.*?)"?\\s*$`, "m"))?.[1];
        return {
          slug: file.replace(/\.mdx?$/, ""),
          title: field("title")!,
          pubDate: new Date(field("pubDate")!),
          draft: field("draft") === "true",
          // Posts write tags as JSON-style arrays: tags: ["Update", "Feature"]
          tags: JSON.parse(frontmatter.match(/^tags:\s*(\[.*\])\s*$/m)?.[1] ?? "[]") as string[],
        };
      });
    const published = posts.filter((post) => !post.draft);
    const newest = [...published].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf())[0];

    function feedItems() {
      const xml = readPage("rss.xml");
      const items = new XMLParser({ isArray: (name) => name === "item" || name === "category" })
        .parse(xml).rss.channel.item as Array<Record<string, unknown>>;
      return items;
    }

    it("is served at /rss.xml and is well-formed XML", () => {
      expect(existsSync(join(dist, "rss.xml"))).toBe(true);
      expect(XMLValidator.validate(readPage("rss.xml"))).toBe(true);
    });

    it("names the blog and links to the site", () => {
      const channel = new XMLParser().parse(readPage("rss.xml")).rss.channel;
      expect(channel.title).toBe("Hey Bible Blog");
      expect(channel.link).toMatch(/^https:\/\/heybible\.org\/?$/);
    });

    it("lists the newest post first, with its link, date, description and tags", () => {
      const [first] = feedItems();
      expect(first.title).toBe(newest.title);
      expect(first.link).toBe(`https://heybible.org/blog/${newest.slug}/`);
      expect(new Date(first.pubDate as string).valueOf()).toBe(newest.pubDate.valueOf());
      expect(first.description).toBeTruthy();
      expect(first.category ?? []).toEqual(newest.tags);
    });

    it("has one item per published post", () => {
      expect(feedItems()).toHaveLength(published.length);
    });

    it("leaves drafts out", () => {
      // The blog has no draft to check the built feed against, so hand one to
      // the code that picks the feed's items.
      const post = (id: string, pubDate: string, draft = false) => ({
        id,
        data: blogSchema.parse({ title: id, description: id, pubDate, draft }),
      });
      const items = selectFeedItems([
        post("older", "2026-01-01"),
        post("unpublished", "2026-12-01", true),
        post("newer", "2026-06-01"),
      ]);
      expect(items.map((item) => item.link)).toEqual(["/blog/newer/", "/blog/older/"]);
    });

    it("is advertised in the head of every page and linked from the blog index", () => {
      const alternate =
        '<link rel="alternate" type="application/rss+xml" title="Hey Bible Blog" href="/rss.xml">';
      for (const page of ["index.html", "blog/index.html", "blog/welcome/index.html", "about/index.html"]) {
        expect(readPage(page), page).toContain(alternate);
      }
      expect(readPage("blog/index.html")).toMatch(/<a href="\/rss\.xml"[^>]*>[^<]*RSS[^<]*<\/a>/);
    });
  });

  describe("Content collection schema", () => {
    it("seed post has correct frontmatter reflected in output", () => {
      const html = readPage("blog/welcome/index.html");
      expect(html).toContain("Welcome to the Hey Bible Blog");
      expect(html).toContain("Hey Bible Team");
      expect(html).toContain("Update");
    });
  });

  describe("Homepage", () => {
    it("contains carousel slides", () => {
      const html = readPage("index.html");
      expect(html).toContain("carousel-slide");
      expect(html).toContain("carousel-3.webp");
    });

    it("contains lightbox", () => {
      const html = readPage("index.html");
      expect(html).toContain("lightbox");
      expect(html).toContain("lightbox-close");
    });

    it("contains JSON-LD structured data", () => {
      const html = readPage("index.html");
      expect(html).toContain("SoftwareApplication");
      expect(html).toContain("schema.org");
    });

    it("uses the app's tagline, Your AI-powered Bible companion, in the title, heading and JSON-LD", () => {
      const html = readPage("index.html");
      expect(html).toContain("<title>Hey Bible - Your AI-powered Bible companion</title>");
      expect(html).toMatch(/<h1[^>]*>Your AI-powered Bible companion<\/h1>/);
      expect(html).toContain('"description":"Your AI-powered Bible companion. Search,');
    });

    it("no longer calls Hey Bible a complete Bible companion anywhere on the site or in the brand art", () => {
      const sources = [
        "src/pages/index.astro",
        "src/layouts/BaseLayout.astro",
        "package.json",
        "brand/og-image.html",
        "brand/store/hero.html",
      ];
      for (const file of sources) {
        const text = readFileSync(join(import.meta.dirname, "..", file), "utf-8");
        expect(text, file).not.toMatch(/complete bible companion/i);
      }
      for (const file of ["brand/og-image.html", "brand/store/hero.html"]) {
        expect(readFileSync(join(import.meta.dirname, "..", file), "utf-8"), file).toContain(
          '<p class="tagline">Your AI-powered Bible companion</p>',
        );
      }
    });
  });

  describe("AI agent gateway", () => {
    it("homepage links to the agents page with an 'AI Agents' CTA badge", () => {
      const html = readPage("index.html");
      expect(html).toContain('href="/agents"');
      expect(html).toContain("Build with");
      expect(html).toContain("AI Agents");
    });

    it("header nav includes a For Agents link", () => {
      const html = readPage("index.html");
      expect(html).toContain("For Agents");
    });

    it("features page surfaces the developer/agent section", () => {
      const html = readPage("features/index.html");
      expect(html).toContain("For Developers &amp; AI Agents");
      expect(html).toContain("give your AI agent access to your Hey Bible account");
      expect(html).not.toContain("access to the Bible");
      expect(html).not.toContain("quote Scripture");
      expect(html).not.toContain("gateway");
      expect(html).toContain("Connect your AI agent →");
      expect(html).toContain("MCP Server");
      expect(html).toContain("Agent Skill");
      expect(html).toContain("CLI");
    });

    it("agents page describes every connection method", () => {
      const html = readPage("agents/index.html");
      expect(html).toContain("Give your AI agent access to your Hey Bible account");
      // Agents reach a person's account; we don't hand out Bible text directly.
      expect(html).not.toContain("access to the Bible");
      expect(html).not.toContain("access to Scripture");
      expect(html).toContain("@hey-bible/cli");
      expect(html).toContain("@hey-bible/mcp");
      expect(html).toContain("@hey-bible/client");
      expect(html).toContain("ClawHub");
      expect(html).toContain("api.heybible.app");
    });

    it("agents page has a developer-focused SEO title", () => {
      const html = readPage("agents/index.html");
      expect(html).toContain("<title>Hey Bible for AI Agents");
    });

    it("agents page has a copy button on each command block", () => {
      const html = readPage("agents/index.html");
      // one copy button per connection method (4)
      expect((html.match(/class="copy-btn/g) || []).length).toBe(4);
      expect(html).toContain('aria-label="Copy command"');
    });

    it("offers four ways to connect", () => {
      const html = readPage("agents/index.html");
      expect(html).toContain("Four ways to connect");
      expect(html).toContain("REST API &amp; SDK");
    });

    it("marks off-site links with an external-link icon (not on internal links)", () => {
      const agents = readPage("agents/index.html");
      // external-link icon on the 2 hero buttons + 1 bottom CTA; the method
      // cards intentionally use a plain arrow (reads better in the cards)
      expect((agents.match(/external-link-icon/g) || []).length).toBe(3);
      // in-site nav uses a plain arrow, not the external icon
      const home = readPage("index.html");
      expect(home).not.toContain("external-link-icon");
    });

    it("publishes the launch blog post", () => {
      const html = readPage("blog/the-bible-for-ai-agents/index.html");
      expect(html).toContain("The Bible, for AI Agents");
      expect(html).toContain("Moses");
    });

    it("publishes the agent quickstart tutorial", () => {
      const html = readPage("blog/give-your-agent-a-bible/index.html");
      expect(html).toContain("Give Your AI Agent a Bible");
      expect(html).toContain("@hey-bible/cli");
      expect(html).toContain("HEY_BIBLE_API_KEY");
      expect(html).toContain("read-centric");
      expect(html).toContain("Tutorial");
      // the ClawHub steer prompt renders as a normal Shiki code block...
      expect(html).toContain("inspect the ClawHub skill metadata");
      expect(html).toContain("do not invent missing requirements");
      // ...not the bespoke <pre> the draft hand-rolled (which blended into the
      // page background in dark mode)
      expect(html).not.toContain("text-xs rounded-xl p-3 pr-12");
      // every code block gets a copy button injected client-side
      expect(html).toContain("copy-btn");
    });

    it("publishes the creative use cases post", () => {
      const html = readPage(
        "blog/creative-use-cases-hey-bible-skill-cli/index.html",
      );
      expect(html).toContain("Creative Use Cases for the Hey Bible Skill");
      expect(html).toContain("Moses");
      expect(html).toContain("Personalized Devotional Companions");
      expect(html).toContain("read-oriented");
      // categorized under the new Agents/Developers tags
      expect(html).toContain("Agents");
      expect(html).toContain("Developers");
    });
  });

  describe("Storybook Sticker theme", () => {
    const stylesheet = () => {
      const href = readPage("index.html").match(/href="(\/_astro\/[^"]+\.css)"/)?.[1];
      expect(href, "homepage should link a stylesheet").toBeTruthy();
      return readFileSync(join(dist, href!), "utf-8");
    };

    it("loads Fredoka for headings alongside Nunito", () => {
      const html = readPage("index.html");
      expect(html).toContain("family=Fredoka");
      expect(html).toContain("family=Nunito");
      expect(stylesheet()).toMatch(/--font-heading:\s*["']?Fredoka/);
    });

    it("uses the cream page by day and the night sky in dark mode", () => {
      const css = stylesheet().toLowerCase();
      expect(css).toContain("--color-retro-bg:#f3e8d6");
      expect(css).toMatch(/html\[data-theme="?dark"?\]\{[^}]*--color-retro-bg:#232b3d/);
      // the old sky-blue theme is gone
      expect(css).not.toContain("#7fcdeb");
    });

    it("gives lists in blog posts their bullets and numbers back", () => {
      const css = stylesheet();
      expect(css).toMatch(/\.blog-prose ul\{list-style-type:disc\}/);
      expect(css).toMatch(/\.blog-prose ol\{list-style-type:decimal\}/);
    });

    it("draws the logo as the book-and-cross mark beside the wordmark", () => {
      const html = readPage("index.html");
      expect(html).toMatch(/<svg[^>]*class="logo-mark"/);
      expect(html).toMatch(/class="logo-wordmark[^"]*"[^>]*>Hey Bible</);
      expect(html).not.toContain("logo-small.png");
    });

    it("gives each logo mark on a page its own mask", () => {
      const html = readPage("about/index.html");
      const ids = [...html.matchAll(/<mask id="(logo-mark-[^"]+)"/g)].map((m) => m[1]);
      expect(ids.length).toBe(2); // header and the About badge
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(html).toContain(`mask="url(#${id})"`);
    });

    it("numbers the logo masks per page, so every build writes the same ids", () => {
      const ids = [...readPage("about/index.html").matchAll(/<mask id="(logo-mark-[^"]+)"/g)].map((m) => m[1]);
      expect(ids).toEqual(["logo-mark-1", "logo-mark-2"]);
    });

    it("sets quiet copy in the soft text colour rather than faded ink", () => {
      expect(readPage("blog/welcome/index.html")).toMatch(/<p class="text-sm text-soft">\s*By /);
      expect(readPage("blog/index.html")).toMatch(/class="text-xs text-soft mb-2"/);
      expect(stylesheet()).toMatch(/\.text-soft,\.text-soft \*\{color:var\(--color-retro-text-soft\)\}/);
    });

    it("labels a logo that stands alone and hides the one beside the wordmark", () => {
      const html = readPage("about/index.html");
      expect(html).toMatch(/<svg[^>]*class="logo-mark"[^>]*aria-label="Hey Bible app logo"/);
      expect(html).toMatch(/<svg[^>]*class="logo-mark"[^>]*aria-hidden="true"/);
    });

    it("puts a sheep sticker on the homepage, hidden from screen readers", () => {
      const html = readPage("index.html");
      expect(html).toMatch(/<span[^>]*class="sticker-art[^"]*"[^>]*aria-hidden="true"[^>]*data-sticker="sheep"/);
    });

    it("cuts cards out as stickers", () => {
      expect(readPage("features/index.html")).toMatch(/class="feature-card sticker-card/);
      expect((readPage("agents/index.html").match(/class="sticker-card/g) || []).length).toBe(4);
      expect(readPage("blog/index.html")).toMatch(/<article[^>]*class="sticker-card/);
      expect(readPage("blog/welcome/index.html")).toContain('class="sticker-card');
    });

    it("sets tags as ink-on-pastel pills, not white on the accent colour", () => {
      const html = readPage("blog/welcome/index.html");
      expect(html).toMatch(/class="sticker-pill[^"]*"[^>]*>\s*Update/);
      expect(html).not.toContain("color: #ffffff");
      expect(readPage("blog/index.html")).not.toContain("color: #ffffff");
    });

    it("shows the giving note as a pill in the header and the mobile menu", () => {
      const html = readPage("index.html");
      expect((html.match(/class="charity-pill sticker-pill/g) || []).length).toBe(2);
    });

    it("describes the default share image as 1200 by 630", () => {
      const html = readPage("index.html");
      expect(html).toContain('property="og:image" content="https://heybible.org/img/og-image.png"');
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
    });

    it("offers the moving share image wherever the default picture is used", () => {
      const html = readPage("index.html");
      const video = "https://heybible.org/video/og.mp4";
      expect(html).toContain(`property="og:video" content="${video}"`);
      expect(html).toContain(`property="og:video:secure_url" content="${video}"`);
      expect(html).toContain('property="og:video:type" content="video/mp4"');
      expect(html).toContain('property="og:video:width" content="1200"');
      expect(html).toContain('property="og:video:height" content="630"');
      expect(existsSync(join(dist, "video/og.mp4"))).toBe(true);
    });

    it("leaves the video off a page with its own share image", () => {
      expect(readPage("features/index.html")).not.toContain("og:video");
      expect(readPage("blog/welcome/index.html")).not.toContain("og:video");
    });

    it("leaves the size off when a post brings its own share image", () => {
      const html = readPage("blog/welcome/index.html");
      expect(html).toContain("welcome-hero.png");
      expect(html).not.toContain("og:image:width");
    });

    it("sets the browser colour for day and night", () => {
      const html = readPage("index.html");
      expect(html).toContain('name="theme-color" content="#F3E8D6" media="(prefers-color-scheme: light)"');
      expect(html).toContain('name="theme-color" content="#232B3D" media="(prefers-color-scheme: dark)"');
    });

    it("ships cream manifest colours and the icon files", () => {
      const manifest = JSON.parse(readPage("site.webmanifest"));
      expect(manifest.theme_color).toBe("#F3E8D6");
      expect(manifest.background_color).toBe("#F3E8D6");
      for (const icon of manifest.icons) {
        expect(existsSync(join(dist, icon.src)), `${icon.src} should exist`).toBe(true);
      }
      expect(existsSync(join(dist, "img/og-image.png"))).toBe(true);
      expect(existsSync(join(dist, "favicon.ico"))).toBe(true);
    });
  });

  describe("New-look post", () => {
    it("publishes the post about the new look, on the blog and under its tags", () => {
      const post = readPage("blog/a-new-look/index.html");
      expect(post).toContain("A New Look for Hey Bible");
      expect(readPage("blog/index.html")).toContain("A New Look for Hey Bible");
      expect(readPage("blog/tag/update/index.html")).toContain("A New Look for Hey Bible");
    });

    it("shows the app in it, with every picture the post names in the build", () => {
      const post = readPage("blog/a-new-look/index.html");
      for (const name of ["before-after", "app", "night", "verse"]) {
        expect(post, `a-new-look-${name}.png`).toContain(`/img/blog/a-new-look-${name}.png`);
        expect(existsSync(join(dist, `img/blog/a-new-look-${name}.png`))).toBe(true);
      }
      expect(existsSync(join(dist, "img/blog/a-new-look-hero.png"))).toBe(true);
      expect(existsSync(join(dist, "img/blog/a-new-look-hero-dark.png"))).toBe(true);
    });

    it("says where the look is live today and which app version brings it, without promising a store date", () => {
      const post = readPage("blog/a-new-look/index.html");
      expect(post).toContain("https://heybible.app");
      expect(post).toContain("in version 3.1");
      expect(post).not.toMatch(/(coming|available|arrives?) (on|by) (January|February|March|April|May|June|July|August|September|October|November|December)/);
    });

    it("plays its hero as a silent loop that starts on the hero picture, by day and by night", () => {
      const post = readPage("blog/a-new-look/index.html");
      const videos = [...post.matchAll(/<video data-post-video [^>]*>/g)].map(([tag]) => tag);
      expect(videos).toHaveLength(2);
      const [day, night] = videos;
      expect(day).toContain('src="/video/a-new-look-hero.mp4"');
      expect(day).toContain('poster="/img/blog/a-new-look-hero.png"');
      expect(day).toMatch(/class="[^"]*only-light"/);
      expect(night).toContain('src="/video/a-new-look-hero-dark.mp4"');
      expect(night).toContain('poster="/img/blog/a-new-look-hero-dark.png"');
      expect(night).toMatch(/class="[^"]*only-dark"/);
      for (const video of videos) {
        // Browsers only start a video by themselves when it is silent
        for (const attribute of ["muted", "loop", "playsinline"]) {
          expect(video, attribute).toMatch(new RegExp(`\\s${attribute}(\\s|>)`));
        }
        // Nothing downloads until the page decides to play it
        expect(video).toContain('preload="none"');
        expect(video).not.toMatch(/\sautoplay/);
        expect(video).toContain('aria-label="A New Look for Hey Bible"');
      }
      for (const file of ["video/a-new-look-hero.mp4", "video/a-new-look-hero-dark.mp4"]) {
        expect(existsSync(join(dist, file)), file).toBe(true);
      }
      // The still pictures are only drawn as posters now, not as <img> as well
      expect(post).not.toContain('<img src="/img/blog/a-new-look-hero');
    });

    it("plays the hero loop on the post's card in the blog list and under its tags", () => {
      for (const page of ["blog/index.html", "blog/tag/update/index.html"]) {
        const html = readPage(page);
        expect(html, page).toMatch(/<video data-post-video src="\/video\/a-new-look-hero\.mp4" poster="\/img\/blog\/a-new-look-hero\.png"[^>]*class="w-full h-48 object-cover only-light"/);
        expect(html, page).toMatch(/<video data-post-video src="\/video\/a-new-look-hero-dark\.mp4" poster="\/img\/blog\/a-new-look-hero-dark\.png"[^>]*class="w-full h-48 object-cover only-dark"/);
      }
      // Posts without a video keep their pictures
      expect(readPage("blog/index.html")).toContain('<img src="/img/blog/welcome-hero.png"');
    });

    it("sends the day loop as the post's link preview video, at the size of the file", () => {
      const html = readPage("blog/a-new-look/index.html");
      const video = "https://heybible.org/video/a-new-look-hero.mp4";
      expect(html).toContain('property="og:image" content="https://heybible.org/img/blog/a-new-look-hero.png"');
      expect(html).toContain(`property="og:video" content="${video}"`);
      expect(html).toContain(`property="og:video:secure_url" content="${video}"`);
      expect(html).toContain('property="og:video:type" content="video/mp4"');
      expect(html).toContain('property="og:video:width" content="1600"');
      expect(html).toContain('property="og:video:height" content="900"');
      // The picture is the video's first frame, so it is the same size
      expect(html).toContain('property="og:image:width" content="1600"');
      expect(html).toContain('property="og:image:height" content="900"');
      // One video, the day one, whatever the reader's colour mode
      const tags = [...html.matchAll(/<meta property="og:video" content="([^"]+)"/g)].map(([, url]) => url);
      expect(tags).toEqual([video]);
    });

    it("plays the App Store header loop in the built post", () => {
      const post = readPage("blog/a-new-look/index.html");
      expect(post).toMatch(/<video[^>]+src="\/video\/app-store-header\.mp4"[^>]+muted[^>]+playsinline/);
      expect(existsSync(join(dist, "video/app-store-header.mp4"))).toBe(true);
    });
  });

  describe("Newest Bible translations guide", () => {
    const slug = "newest-bible-translations";
    const title = "The newest Bible translations (2026)";

    it("publishes the guide with its title, description and hero", () => {
      const post = readPage(`blog/${slug}/index.html`);
      expect(post).toContain(`<title>${title} | Hey Bible Blog</title>`);
      expect(post).toMatch(/<meta name="description" content="What is the newest Bible translation\?[^"]+">/);
      expect(post).toContain(`<link rel="canonical" href="https://heybible.org/blog/${slug}/">`);
      expect(post).toContain(`property="og:image" content="https://heybible.org/img/blog/${slug}-hero.png"`);
      expect(existsSync(join(dist, `img/blog/${slug}-hero.png`))).toBe(true);
    });

    it("is listed on the blog, under the Guide tag and in the RSS feed", () => {
      expect(readPage("blog/index.html")).toContain(title);
      expect(readPage("blog/tag/guide/index.html")).toContain(title);
      const items = new XMLParser({ isArray: (name) => name === "item" || name === "category" })
        .parse(readPage("rss.xml")).rss.channel.item as Array<Record<string, unknown>>;
      const item = items.find((entry) => entry.link === `https://heybible.org/blog/${slug}/`);
      expect(item?.title).toBe(title);
      expect(item?.description).toMatch(/^What is the newest Bible translation\?/);
      expect(item?.category).toEqual(["Guide"]);
    });

    it("answers the question first, and ends with the questions people search for", () => {
      const post = readPage(`blog/${slug}/index.html`);
      const prose = post.slice(post.indexOf('class="blog-prose"'));
      const firstParagraph = prose.match(/<p>([\s\S]*?)<\/p>/)![1];
      expect(firstParagraph).toContain("ESV");
      expect(firstParagraph).toContain("Catholic American Bible");
      const faq = prose.slice(prose.indexOf("Frequently asked questions"));
      for (const question of [
        "What is the newest Bible translation?",
        "Is there a new Bible coming out?",
        "What changed in the ESV in 2025?",
        "What is the HBFV Bible translation?",
      ]) {
        expect(faq).toMatch(new RegExp(`<h3[^>]*>${question.replace(/[?]/g, "\\?")}</h3>`));
      }
    });

    it("says which translations are in Hey Bible and links to the download page", () => {
      const post = readPage(`blog/${slug}/index.html`);
      expect(post).toContain("Hey Bible has seven translations: CSB, ESV, KJV, NASB, NKJV, NLT and WEB.");
      expect(post).toContain('href="/download"');
      expect(post).toContain('href="/blog/new-translations/"');
    });

    it("keeps the announcement at its address, retitled as Hey Bible's own news and pointing to the guide", () => {
      const announcement = readPage("blog/new-translations/index.html");
      expect(announcement).toContain(
        "<title>Hey Bible adds five Bible translations: CSB, NASB, NKJV, NLT and WEB | Hey Bible Blog</title>",
      );
      expect(announcement).toMatch(/<meta name="description" content="In June 2026 the Hey Bible app added five translations[^"]+">/);
      expect(announcement).toContain(`href="/blog/${slug}/"`);
    });
  });

  describe("Podcast posts", () => {
    it("publishes the Season 2 behind-the-scenes post under the Podcast tag", () => {
      const post = readPage("blog/behind-the-scenes-season-2/index.html");
      expect(post).toContain("Behind the Scenes: Building Hey Bible Podcast Season 2");
      expect(post).toContain('href="/blog/tag/podcast"');

      const tagPage = readPage("blog/tag/podcast/index.html");
      expect(tagPage).toContain("Behind the Scenes: Building Hey Bible Podcast Season 2");
    });
  });

  describe("Noindex pages", () => {
    it("account has noindex", () => {
      const html = readPage("account/index.html");
      expect(html).toContain('name="robots" content="noindex"');
    });

    it("privacy has noindex", () => {
      const html = readPage("privacy/index.html");
      expect(html).toContain('name="robots" content="noindex"');
    });

    it("terms has noindex", () => {
      const html = readPage("terms/index.html");
      expect(html).toContain('name="robots" content="noindex"');
    });
  });

  describe("Analytics", () => {
    const htmlPages = (dir: string): string[] =>
      readdirSync(join(dist, dir), { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return htmlPages(path);
        return entry.name.endsWith(".html") ? [path] : [];
      });

    /** The page's own module scripts, by address. */
    const moduleScripts = (html: string) =>
      [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map((match) => match[1]);

    it("loads the PostHog starter on every page", () => {
      const pages = htmlPages("");
      expect(pages.length).toBeGreaterThan(20);
      const starters = new Set<string>();
      for (const page of pages) {
        const starter = moduleScripts(readPage(page)).filter((src) =>
          readFileSync(join(dist, src), "utf-8").includes("phc_Aw3Xr2sR8jCB7BNQKX8eaazkbciVCXgvMFSkAnFX4Nj6"),
        );
        expect(starter, page).toHaveLength(1);
        starters.add(starter[0]);
      }
      // One file, shared and cached across the site
      expect(starters.size).toBe(1);
    });

    it("is named in the privacy policy as cookieless, for all three sites", () => {
      const text = readPage("privacy/index.html").replace(/\s+/g, " ");
      expect(text).toContain("<strong>PostHog</strong> — cookieless usage analytics for our websites");
      expect(text).toContain("It is cookieless: it sets no cookies and stores nothing in Your browser.");
      // The Worker forwards the visitor's IP, so the policy must not claim PostHog never keeps it
      expect(text).toContain("PostHog receives Your IP address with each visit.");
      for (const site of ["heybible.org", "podcast.heybible.org", "docs.heybible.app"]) expect(text).toContain(site);
      expect(text).toContain('href="https://posthog.com/privacy"');
      expect(text).toContain("Last updated: December 14, 2026");
    });

    it("checks the host before it loads posthog-js, and sends to /ingest", () => {
      const src = moduleScripts(readPage("index.html")).find((path) =>
        readFileSync(join(dist, path), "utf-8").includes("phc_"),
      )!;
      const starter = readFileSync(join(dist, src), "utf-8");
      expect(starter).toContain('"heybible.org"');
      expect(starter).toContain('api_host:"/ingest"');
      expect(starter).toContain('cookieless_mode:"always"');
      // posthog-js itself is a separate file, fetched only on heybible.org
      expect(starter).toMatch(/import\("\.\/[^"]+\.js"\)/);
      expect(starter.length).toBeLessThan(5000);
    });
  });
});
