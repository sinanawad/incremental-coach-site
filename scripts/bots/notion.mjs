// Notion API helpers and the Notion page -> content file conversion.
// Pure functions (slugify, cleanMarkdown, buildFile) are unit-tested in notion.test.mjs.

const NOTION_API = 'https://api.notion.com/v1';
// 2026-03-11 supports both data source queries and GET /pages/{id}/markdown (Markdown v1 by default).
const NOTION_VERSION = '2026-03-11';

// Where each Notion database goes in the repo. IDs are Notion data source IDs (not secret).
export const COLLECTIONS = {
  posts: {
    dataSource: '42e8b63f-89a6-8148-ba0a-000b6b038c06', // incremental.coach > Writing > Posts
    dir: 'src/content/posts',
    branchPrefix: 'post/',
  },
  excerpts: {
    dataSource: '42e8b63f-89a6-813a-88c1-000b73957d7c', // incremental.coach > Excerpts > Excerpts
    dir: 'src/content/excerpts',
    branchPrefix: 'excerpt/',
  },
};

export async function notion(path, { method = 'GET', body } = {}) {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error('NOTION_TOKEN is not set');
  const res = await fetch(`${NOTION_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Notion-Version': NOTION_VERSION,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Notion ${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

/** All pages in a data source with Status = Done. */
export async function donePages(dataSource) {
  const pages = [];
  let cursor;
  do {
    const r = await notion(`/data_sources/${dataSource}/query`, {
      method: 'POST',
      body: { filter: { property: 'Status', status: { equals: 'Done' } }, start_cursor: cursor, page_size: 100 },
    });
    pages.push(...r.results);
    cursor = r.has_more ? r.next_cursor : undefined;
  } while (cursor);
  return pages;
}

export async function pageMarkdown(pageId) {
  return notion(`/pages/${pageId}/markdown`);
}

/** Sets Status (and optionally PR / Error) on a Notion page. */
// Workers Builds preview of a branch: https://<branch alias>-<worker>.<subdomain>.workers.dev
// Alias = branch with "/" as "-". Cloudflare limits alias + "-" + worker name to 63 characters
// (developers.cloudflare.com/workers/configuration/previews/); longer branches get no link.
const WORKER = 'incremental-coach';
const WORKERS_SUBDOMAIN = 'sinan-640';

export function previewUrl(kind, branch, slug) {
  const alias = branch.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  if (`${alias}-${WORKER}`.length > 63) return null;
  const section = kind === 'posts' ? 'writing' : 'excerpts';
  return `https://${alias}-${WORKER}.${WORKERS_SUBDOMAIN}.workers.dev/${section}/${slug}/`;
}

// Notion property shapes for the fields the edit pass writes back (column name -> value).
function fieldProperty(name, value) {
  if (name === 'Category') return { select: { name: value } };
  if (name === 'Tags') return { multi_select: value.map((t) => ({ name: t })) };
  return { rich_text: [{ type: 'text', text: { content: String(value).slice(0, 1900) } }] };
}

const linkText = (url) => ({ rich_text: url ? [{ type: 'text', text: { content: url, link: { url } } }] : [] });

export async function setStatus(pageId, status, { pr, preview, error, fields } = {}) {
  const properties = { Status: { status: { name: status } } };
  for (const [name, value] of Object.entries(fields ?? {})) properties[name] = fieldProperty(name, value);
  // PR and Preview are text columns holding a link, so the article URL column is the only URL-type
  // property: Notion's clipper and share sheet fill an arbitrary URL-type column.
  if (pr !== undefined) properties.PR = linkText(pr);
  if (preview !== undefined) properties.Preview = linkText(preview);
  if (error !== undefined) {
    properties.Error = { rich_text: error ? [{ type: 'text', text: { content: error.slice(0, 1900) } }] : [] };
  }
  return notion(`/pages/${pageId}`, { method: 'PATCH', body: { properties } });
}

// ---------- property readers ----------

const plain = (rich = []) => rich.map((t) => t.plain_text ?? '').join('').trim();

/** Reads the properties this pipeline uses into plain values (missing ones are undefined). */
// First http(s) link in the page body (bare or inside a Markdown link). The Web Clipper puts the
// article link at the top of the page and fills no columns, so this stands in for an empty URL column.
export function firstLink(body) {
  const m = body.match(/https?:\/\/[^\s<>()\[\]"']+/);
  return m ? m[0].replace(/[.,;:!?]+$/, '') : undefined;
}

export function readProps(page) {
  const p = page.properties ?? {};
  const get = (name) => p[name];
  const titleProp = Object.values(p).find((v) => v?.type === 'title');
  const text = (name) => (get(name)?.type === 'rich_text' ? plain(get(name).rich_text) || undefined : undefined);
  return {
    title: titleProp ? plain(titleProp.title) || undefined : undefined,
    description: text('Description'),
    category: get('Category')?.select?.name,
    tags: (get('Tags')?.multi_select ?? []).map((o) => o.name),
    date: get('Date')?.date?.start?.slice(0, 10),
    url: get('URL')?.url ?? undefined,
    sourceTitle: text('Source title'),
    sourceSite: text('Source site'),
    sourceAuthor: text('Source author'),
    tldr: text('TL;DR'),
    sourceAccess: get('Source access')?.select?.name, // optional Notion select: free | paywalled | cc
    sourceLicense: text('Source license'),
    verdict: text('Verdict'),
    pr: get('PR')?.url ?? (get('PR')?.type === 'rich_text' ? plain(get('PR').rich_text) || undefined : undefined),
  };
}

// ---------- conversion ----------

/**
 * Web clips take the page's tab title, which often ends with the site or author name
 * ("Better testing for better software · Jon Seager"). Drops that ending when it matches one of `names`.
 */
export function stripSiteSuffix(title, names) {
  const known = names.filter(Boolean).map((n) => n.trim().toLowerCase());
  const m = title.match(/^(.+?)\s+[·|–—-]\s+([^·|–—]+)$/);
  if (!m || !known.includes(m[2].trim().toLowerCase())) return title;
  return m[1].trim();
}

export function slugify(title) {
  return title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

// Notion Markdown v1 tags that are not standard Markdown. They are left in place and listed
// in the PR, so the editor (daily Claude task) or Sinan can turn them into plain Markdown.
const NOTION_TAGS = /<(callout|details|summary|columns|column|table|span|mention-[a-z-]+|audio|video|file|pdf|page|database|table_of_contents|synced_block|synced_block_reference|custom-block|unknown)\b/g;

/** Cleans Notion Markdown v1 and returns { body, warnings }. */
// Notion's Markdown export can put one block per line with no blank line between them, which
// Markdown reads as one paragraph. Put a blank line between blocks; keep lists, tables, indented
// continuations and code fences together. Each quote line becomes its own quote, as Notion shows it.
const KEEP_TOGETHER = /^(\s*([-*+]|\d+[.)])\s|\s*\||\s{2,}|\t)/;
export function separateBlocks(md) {
  const out = [];
  let fence = false;
  for (const line of md.split('\n')) {
    const prev = out[out.length - 1];
    if (!fence && prev !== undefined && prev.trim() && line.trim()) {
      const sameList = KEEP_TOGETHER.test(prev) && KEEP_TOGETHER.test(line);
      const continuation = KEEP_TOGETHER.test(prev) && /^\s/.test(line);
      if (!sameList && !continuation && !line.startsWith('```')) out.push('');
    }
    if (line.trimStart().startsWith('```')) fence = !fence;
    out.push(line);
  }
  return out.join('\n');
}

export function cleanMarkdown(md, { truncated = false } = {}) {
  const warnings = [];
  let body = md
    .replace(/\r\n/g, '\n')
    .replace(/^[ \t]*<(empty-block|p)\s*\/>[ \t]*$/gm, '') // Notion's explicit blank lines
    .replace(/\s*\{color="[^"]*"\}/g, ''); // block colour attributes
  body = separateBlocks(body).replace(/\n{3,}/g, '\n\n').trim();

  const tags = new Set([...body.matchAll(NOTION_TAGS)].map((m) => m[1]));
  if (tags.size) warnings.push(`Notion-only blocks to convert by hand: ${[...tags].map((t) => `\`<${t}>\``).join(', ')}`);
  if (/!\[[^\]]*\]\([^)]+\)/.test(body)) {
    warnings.push('Contains images: Notion image links expire, so images must be added to the repo by hand.');
  }
  if (truncated) warnings.push('Notion returned a truncated page: some content may be missing.');
  return { body: body + '\n', warnings };
}

const q = (s) => JSON.stringify(s); // a JSON string is a valid YAML double-quoted string

/**
 * Builds the content file for one Notion page. Fields that are empty in Notion are left out:
 * the build then fails until the editor (daily Claude task) proposes them. Returns { path, content, missing }.
 */
export function buildFile(kind, props, body, { today }) {
  const lines = ['---', `title: ${q(props.title)}`];
  const missing = [];
  if (kind === 'posts') {
    if (props.description) lines.push(`description: ${q(props.description)}`);
    else missing.push('description');
  }
  lines.push(`date: ${props.date || today}`);
  if (props.category) lines.push(`category: ${props.category}`);
  else missing.push('category');
  if (props.tags.length) lines.push(`tags: [${props.tags.join(', ')}]`);
  else missing.push('tags');
  if (kind === 'excerpts') {
    lines.push('source:');
    lines.push(`  title: ${q(props.sourceTitle || '')}`);
    if (props.sourceAuthor) lines.push(`  author: ${q(props.sourceAuthor)}`);
    lines.push(`  site: ${q(props.sourceSite || '')}`);
    lines.push(`  url: ${q(props.url)}`);
    if (props.sourceAccess) lines.push(`  access: ${props.sourceAccess}`);
    if (props.sourceLicense) lines.push(`  license: ${q(props.sourceLicense)}`);
    if (!props.sourceTitle) missing.push('source.title');
    if (!props.sourceAuthor) missing.push('source.author');
    if (!props.sourceSite) missing.push('source.site');
    if (props.verdict) lines.push(`verdict: ${q(props.verdict)}`);
    if (props.tldr) lines.push(`tldr: ${q(props.tldr)}`);
  }
  lines.push('draft: false', '---', '');
  if (kind === 'posts' && !/^(\*\*)?TL;DR/.test(body.trim())) missing.push('TL;DR first paragraph');
  const slug = slugify(props.title);
  return { slug, path: `${COLLECTIONS[kind].dir}/${slug}.md`, content: lines.join('\n') + '\n' + body, missing };
}
