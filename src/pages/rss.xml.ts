import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';
import { feedItems } from '../lib/feed';

/** The blog as an RSS feed at /rss.xml, newest post first. Drafts stay out. */
export async function GET(context: APIContext) {
  return rss({
    title: 'Hey Bible Blog',
    description: 'News, updates, and tutorials from the Hey Bible team.',
    site: context.site!,
    items: feedItems(await getCollection('blog')),
    customData: '<language>en-us</language>',
  });
}
