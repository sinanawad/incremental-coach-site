// Draft guard: every page reads content through these helpers,
// so an entry with `draft: true` is never listed and never gets a page on production.
// Exception: Workers Builds preview builds (any branch other than main) include drafts,
// marked "Draft" on the page, so a draft can be read on its preview URL before merging.
// WORKERS_CI_BRANCH is set by Workers Builds; locally it is unset, so drafts stay hidden.
import { getCollection, type CollectionKey } from 'astro:content';
import { checkPosts, checkExcerpts } from './checks';

const branch = process.env.WORKERS_CI_BRANCH;
export const SHOW_DRAFTS = Boolean(branch) && branch !== 'main';

export async function published<C extends CollectionKey>(name: C) {
  const entries = await getCollection(name, ({ data }) => SHOW_DRAFTS || data.draft !== true);
  return entries;
}

export async function postsByDate() {
  return checkPosts(await published('posts')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export async function excerptsByDate() {
  return checkExcerpts(await published('excerpts')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export async function portfolioOrdered() {
  return (await published('portfolio')).sort(
    (a, b) => a.data.order - b.data.order || b.data.start.valueOf() - a.data.start.valueOf(),
  );
}

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export const CATEGORY = {
  'soft-skills': { label: 'Soft skills', cls: 'soft' },
  coaching: { label: 'Coaching', cls: 'coach' },
  technical: { label: 'Technical', cls: 'tech' },
} as const;

/** About 220 words a minute, rounded up. */
export const readingMinutes = (body = '') => Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 220));

/** First Markdown blockquote in an entry body, used as the teaser quote for excerpts. */
export function firstQuote(body = ''): string | undefined {
  const lines: string[] = [];
  for (const line of body.split('\n')) {
    if (line.startsWith('>')) lines.push(line.replace(/^>\s?/, ''));
    else if (lines.length) break;
  }
  return lines.join(' ').trim() || undefined;
}

export const year = (d?: Date) => (d ? String(d.getUTCFullYear()) : 'now');
export const span = (start: Date, end?: Date) => {
  const a = year(start);
  const b = year(end);
  return a === b ? a : `${a}–${b}`;
};

/** Posts and excerpts in one newest-first list, for the home page stream. */
export async function stream() {
  const posts = (await postsByDate()).map((item) => ({ kind: 'post' as const, item }));
  const excerpts = (await excerptsByDate()).map((item) => ({ kind: 'excerpt' as const, item }));
  return [...posts, ...excerpts].sort((a, b) => b.item.data.date.valueOf() - a.item.data.date.valueOf());
}
export type StreamEntry = Awaited<ReturnType<typeof stream>>[number];

/** Entries per page on the home stream; older entries continue at /page/2/, /page/3/… */
export const STREAM_PAGE_SIZE = 10;
