import type { z } from "astro/zod";
import type { blogSchema } from "./blog-schema";

type BlogPost = { id: string; data: z.output<typeof blogSchema> };

/**
 * The feed's items: published posts only, newest first. Kept apart from
 * src/pages/rss.xml.ts, which only Astro can load, so the tests can hand it
 * a draft (the blog itself has none to check against).
 */
export function feedItems(posts: BlogPost[]) {
  return posts
    .filter((post) => !post.data.draft)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf())
    .map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: `/blog/${post.id}/`,
      categories: post.data.tags,
    }));
}
