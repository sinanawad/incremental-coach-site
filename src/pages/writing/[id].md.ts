// Plain Markdown copy of every post at /writing/<slug>.md, for LLMs and other tools.
// Generated on each build from the same entries as the HTML page, so new posts are covered automatically.
import type { APIRoute, GetStaticPaths } from 'astro';
import type { CollectionEntry } from 'astro:content';
import { published, CATEGORY } from '../../lib/content';

export const getStaticPaths = (async () => {
  const posts = await published('posts');
  return posts.map((entry) => ({ params: { id: entry.id }, props: { entry } }));
}) satisfies GetStaticPaths;

const day = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = ({ props, site }) => {
  const { entry } = props as { entry: CollectionEntry<'posts'> };
  const d = entry.data;
  const meta = [
    `- Author: Sinan`,
    `- Published: ${day(d.date)}`,
    d.updated && `- Updated: ${day(d.updated)}`,
    `- Category: ${CATEGORY[d.category].label}`,
    `- Tags: ${d.tags.join(', ')}`,
    `- Web page: ${new URL(`/writing/${entry.id}/`, site)}`,
  ].filter(Boolean);
  const text = `# ${d.title}\n\n${d.description}\n\n${meta.join('\n')}\n\n---\n\n${(entry.body ?? '').trim()}\n`;
  return new Response(text, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
};
