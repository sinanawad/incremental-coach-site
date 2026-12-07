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

/** Which entries a stream shows: everything (home), only posts (/writing/) or only excerpts (/excerpts/). */
export type StreamFilter = 'all' | 'post' | 'excerpt';
/** First page of each filtered stream; older pages continue at <base>page/2/, <base>page/3/… */
export const STREAM_BASE: Record<StreamFilter, string> = { all: '/', post: '/writing/', excerpt: '/excerpts/' };

/** Posts and excerpts in one newest-first list, for the home page stream; `filter` keeps one kind. */
export async function stream(filter: StreamFilter = 'all') {
  const posts = filter === 'excerpt' ? [] : (await postsByDate()).map((item) => ({ kind: 'post' as const, item }));
  const excerpts = filter === 'post' ? [] : (await excerptsByDate()).map((item) => ({ kind: 'excerpt' as const, item }));
  return [...posts, ...excerpts].sort((a, b) => b.item.data.date.valueOf() - a.item.data.date.valueOf());
}
export type StreamEntry = Awaited<ReturnType<typeof stream>>[number];

/** Entries per page on a stream. */
export const STREAM_PAGE_SIZE = 10;

/** Page 1 of a stream: its entries and the link to page 2, if any. */
export async function streamFirstPage(filter: StreamFilter) {
  const all = await stream(filter);
  return {
    entries: all.slice(0, STREAM_PAGE_SIZE),
    older: all.length > STREAM_PAGE_SIZE ? `${STREAM_BASE[filter]}page/2/` : undefined,
  };
}

/** getStaticPaths for pages 2… of a stream, at <base>page/N/. */
export async function streamPagePaths(filter: StreamFilter) {
  const all = await stream(filter);
  const base = STREAM_BASE[filter];
  const pages = Math.ceil(all.length / STREAM_PAGE_SIZE);
  return Array.from({ length: Math.max(0, pages - 1) }, (_, i) => {
    const n = i + 2;
    return {
      params: { page: String(n) },
      props: {
        n,
        entries: all.slice((n - 1) * STREAM_PAGE_SIZE, n * STREAM_PAGE_SIZE),
        newer: n === 2 ? base : `${base}page/${n - 1}/`,
        older: n < pages ? `${base}page/${n + 1}/` : undefined,
      },
    };
  });
}
