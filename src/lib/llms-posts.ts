import { getCollection } from "astro:content";
import type { LlmsPost } from "./llms";

/** The published blog posts, in the shape src/lib/llms.ts takes. */
export async function llmsPosts(): Promise<LlmsPost[]> {
  return (await getCollection("blog"))
    .filter((post) => !post.data.draft)
    .map((post) => ({
      slug: post.id,
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      author: post.data.author,
      body: post.body ?? "",
    }));
}
