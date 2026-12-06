// One feed for posts and excerpts (per-category feeds are a future phase).
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { postsByDate, excerptsByDate } from '../lib/content';

export async function GET(context: APIContext) {
  const posts = (await postsByDate()).map((p) => ({
    title: p.data.title,
    description: p.data.description,
    pubDate: p.data.date,
    link: `/writing/${p.id}/`,
    categories: [p.data.category, ...p.data.tags],
  }));
  const excerpts = (await excerptsByDate()).map((e) => ({
    title: `Excerpt: ${e.data.title}`,
    description: e.data.verdict ?? `Passages from "${e.data.source.title}" (${e.data.source.site}), with notes.`,
    pubDate: e.data.date,
    link: `/excerpts/${e.id}/`,
    categories: [e.data.category, ...e.data.tags],
  }));
  return rss({
    title: 'incremental.coach',
    description: 'Engineering leadership and coaching. Small improvements, made often, with patience.',
    site: context.site!,
    items: [...posts, ...excerpts].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf()),
    customData: '<language>en</language>',
  });
}
