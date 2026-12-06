// Draft guard: every page reads content through these helpers,
// so an entry with `draft: true` is never listed and never gets a page.
import { getCollection, type CollectionKey } from 'astro:content';

export async function published<C extends CollectionKey>(name: C) {
  const entries = await getCollection(name, ({ data }) => data.draft !== true);
  return entries;
}

export async function postsByDate() {
  return (await published('posts')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export async function excerptsByDate() {
  return (await published('excerpts')).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export async function portfolioOrdered() {
  return (await published('portfolio')).sort(
    (a, b) => a.data.order - b.data.order || b.data.start.valueOf() - a.data.start.valueOf(),
  );
}

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
