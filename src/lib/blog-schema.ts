import { z } from "astro/zod";

/**
 * Frontmatter of a blog post. Kept apart from src/content.config.ts, which
 * only Astro can load, so the tests can check it directly.
 */
export const blogSchema = z.object({
  title: z.string(),
  description: z.string(),
  pubDate: z.coerce.date(),
  updatedDate: z.coerce.date().optional(),
  author: z.string().default("Hey Bible Team"),
  heroImage: z.string().optional(),
  // The same picture drawn for dark mode. Link previews always use heroImage.
  heroImageDark: z.string().optional(),
  // A silent, looping MP4 under public/video/ whose first frame is heroImage.
  // It plays in the post's header and on its blog card, and goes out as the
  // post's og:video (Messages plays it in the link preview). Most posts leave
  // it out and stay a still.
  heroVideo: z.string().optional(),
  // The same loop drawn for dark mode, whose first frame is heroImageDark.
  // Without it, dark mode shows heroImageDark as a still.
  heroVideoDark: z.string().optional(),
  tags: z
    .array(
      z.enum([
        "Update",
        "Feature",
        "Tutorial",
        "Community",
        "Agents",
        "Developers",
        "Podcast",
        "Guide",
      ]),
    )
    .default([]),
  draft: z.boolean().default(false),
})
  .refine((data) => !data.heroVideo || data.heroImage, {
    message: "heroVideo needs a heroImage: it is the poster and the preview for apps that only show stills",
    path: ["heroVideo"],
  })
  .refine((data) => !data.heroVideoDark || (data.heroImageDark && data.heroVideo), {
    message: "heroVideoDark needs a heroImageDark for its poster, and a heroVideo for light mode and link previews",
    path: ["heroVideoDark"],
  });
