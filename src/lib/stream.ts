import { postsByDate, excerptsByDate } from './content';
export async function stream() {
  const p = (await postsByDate()).map((e) => ({ kind: 'post' as const, href: `/writing/${e.id}/`, title: e.data.title, date: e.data.date, sub: e.data.description, category: e.data.category }));
  const x = (await excerptsByDate()).map((e) => ({ kind: 'excerpt' as const, href: `/excerpts/${e.id}/`, title: e.data.title, date: e.data.date, sub: `${e.data.source.site}`, category: e.data.category }));
  return [...p, ...x].sort((a, b) => b.date.valueOf() - a.date.valueOf());
}
