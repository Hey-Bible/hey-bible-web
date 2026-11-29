import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://heybible.org",
  integrations: [
    mdx(),
    // /download is noindex (it redirects phones to their store), so keep it out of the sitemap.
    sitemap({ filter: (page) => !page.endsWith("/download/") }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
