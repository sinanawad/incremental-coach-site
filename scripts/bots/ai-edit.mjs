// Automatic edit pass for a new post or excerpt, run by the Notion-to-PR Action right after it builds
// the file. Claude proposes metadata (description, category, tags, TL;DR, source details, verdict) and
// typo fixes; this code applies them under fixed rules, so Sinan's text and quotes are never rewritten:
// - a field Sinan filled is never overwritten (only an invalid category or tag is mapped),
// - the title is never changed (it names the file and branch); a suggestion goes in the PR comment,
// - a typo fix must match exactly once, stay short and close to the original, and never touch a quote.
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync, writeFileSync } from 'node:fs';
import { slugify } from './notion.mjs';

export const MODEL = 'claude-opus-5-5';
export const CATEGORIES = ['soft-skills', 'coaching', 'technical'];
const ACCESS = ['free', 'paywalled', 'cc'];

const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title_suggestion', 'description', 'category', 'tags', 'tldr', 'source_title', 'source_author',
    'source_site', 'source_access', 'source_license', 'verdict', 'typos', 'notes'],
  properties: {
    title_suggestion: str,
    description: str,
    category: { type: 'string', enum: CATEGORIES },
    tags: { type: 'array', items: str },
    tldr: str,
    source_title: str,
    source_author: str,
    source_site: str,
    source_access: { type: 'string', enum: ACCESS },
    source_license: str,
    verdict: str,
    typos: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: str, to: str } },
    },
    notes: { type: 'array', items: str },
  },
};

const RULES = `You prepare Sinan's writing for his site incremental.coach. You never rewrite his text.
Return JSON only, following the schema. Use "" for a field you leave empty.

- title_suggestion: a better title only if the current one is weak (sentence case, meaningful, no click-bait or
  listicle numbers); otherwise "".
- description: one or two plain sentences, at most 200 characters, for lists and link previews (posts only; "" for excerpts).
- category: exactly one of soft-skills, coaching, technical.
- tags: 1 to 5 lowercase words joined by hyphens. Reuse the existing tags given below; add a new one only when none fits.
- tldr (posts only; "" for excerpts): 2 to 4 sentences summarising the article's own points, in Sinan's voice,
  without the "TL;DR:" prefix. Add nothing the article does not say.
- source_* (excerpts only; "" for posts): taken from the ARTICLE text and metadata below. source_author is the
  person named as author; "unknown" only if the article names none; "" if no article text is available.
  source_access: paywalled if the article is behind a paywall, cc if it carries a Creative Commons license
  (then source_license, e.g. "CC BY 4.0"), otherwise free.
- verdict (excerpts only): at most 140 characters, only if Sinan's commentary states one; otherwise "".
- typos: obvious spelling or grammar slips in Sinan's own text, as exact "from" substrings (a few words,
  unique in the text) and their corrected "to". Never inside quotes (lines starting with ">"). Do not change
  wording, tone or meaning. Empty list if none.
- notes: short items Sinan must know before merging (for example: images must be added by hand, a claim
  that needs a source). Empty list if none.

The site's publishing instructions (AGENTS.md) follow for context:
`;

// Authentication: workload identity federation from GitHub Actions. The SDK reads the ANTHROPIC_FEDERATION_RULE_ID,
// ANTHROPIC_ORGANIZATION_ID, ANTHROPIC_SERVICE_ACCOUNT_ID, ANTHROPIC_WORKSPACE_ID and ANTHROPIC_IDENTITY_TOKEN_FILE
// variables and exchanges the GitHub OIDC token for a short-lived Claude token. GitHub's token lasts about 5 minutes,
// so a fresh one is written before every request. (ANTHROPIC_API_KEY, if set, would take precedence.)
export function claudeConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || (process.env.ANTHROPIC_FEDERATION_RULE_ID && process.env.ANTHROPIC_ORGANIZATION_ID && process.env.ANTHROPIC_IDENTITY_TOKEN_FILE));
}

async function refreshIdentityToken() {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: bearer, ANTHROPIC_IDENTITY_TOKEN_FILE: file } = process.env;
  if (!url || !bearer || !file) return;
  const res = await fetch(`${url}&audience=${encodeURIComponent('https://api.anthropic.com')}`, {
    headers: { Authorization: `Bearer ${bearer}` },
  });
  if (!res.ok) throw new Error(`GitHub OIDC token request failed: ${res.status}`);
  writeFileSync(file, (await res.json()).value, { mode: 0o600 });
}

/** Fetches the article and returns its metadata and plain text, or null if it cannot be read. */
export async function fetchArticle(url) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; incremental-coach-publisher)' },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const meta = (re) => html.match(re)?.[1]?.trim();
    const text = html
      .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      title: meta(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) ?? meta(/<title[^>]*>([^<]+)/i),
      site: meta(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i),
      author: meta(/<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)/i),
      text: text.slice(0, 60000),
    };
  } catch {
    return null;
  }
}

/** Asks Claude for the edit. Throws on API errors or a refusal. */
export async function requestEdit({ kind, props, body, existingTags, article }, client) {
  if (!client) {
    await refreshIdentityToken();
    client = new Anthropic();
  }
  const agents = readFileSync(new URL('../../AGENTS.md', import.meta.url), 'utf8');
  const input = {
    kind: kind === 'posts' ? 'post' : 'excerpt',
    current: {
      title: props.title,
      description: props.description ?? '',
      category: props.category ?? '',
      tags: props.tags,
      source: kind === 'excerpts' ? { url: props.url, title: props.sourceTitle ?? '', author: props.sourceAuthor ?? '', site: props.sourceSite ?? '' } : undefined,
      verdict: props.verdict ?? '',
    },
    existing_tags: existingTags,
  };
  const articlePart = kind === 'excerpts'
    ? `\n\nARTICLE at ${props.url}:\n${article ? JSON.stringify(article) : '(could not be fetched)'}`
    : '';
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: RULES + agents,
    messages: [{
      role: 'user',
      content: `${JSON.stringify(input, null, 2)}\n\nSINAN'S TEXT:\n${body}${articlePart}`,
    }],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to edit this page.');
  const text = response.content.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error(`Claude returned no edit (stop reason: ${response.stop_reason}).`);
  return JSON.parse(text);
}

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

/** Applies typo fixes that are safe: unique match, short, close to the original, outside quotes. */
export function applyTypos(body, typos) {
  const applied = [];
  for (const { from, to } of typos ?? []) {
    if (!from || from === to || from.length > 120) continue;
    if (body.split(from).length !== 2) continue;
    if (distance(from, to) > Math.max(3, Math.floor(from.length / 2))) continue;
    const line = body.split('\n').find((l) => l.includes(from));
    if (!line || line.trimStart().startsWith('>')) continue;
    body = body.replace(from, () => to);
    applied.push(`"${from}" → "${to}"`);
  }
  return { body, applied };
}

const normTag = (t) => slugify(String(t)).replace(/^-+|-+$/g, '');

/**
 * Merges Claude's edit into the page. Returns the new props and body, what changed (for the PR comment),
 * the Notion properties to write back, and notes for Sinan.
 */
export function applyEdit(kind, props, body, edit) {
  const p = { ...props, tags: [...props.tags] };
  const changes = [];
  const notion = {};
  const notes = [...(edit.notes ?? [])];
  const fill = (key, value, label, notionName) => {
    if (p[key] || !value) return;
    p[key] = value;
    changes.push(`${label}: ${value}`);
    if (notionName) notion[notionName] = value;
  };

  if (kind === 'posts') {
    const description = (edit.description ?? '').trim();
    if (description.length <= 200) fill('description', description, 'Description', 'Description');
  }

  if (p.category && !CATEGORIES.includes(p.category)) {
    changes.push(`Category "${p.category}" is not a site category; used ${edit.category}`);
    p.category = undefined;
  }
  fill('category', CATEGORIES.includes(edit.category) ? edit.category : '', 'Category', 'Category');

  const fixed = [...new Set(p.tags.map(normTag).filter(Boolean))];
  if (fixed.join() !== p.tags.join()) changes.push(`Tags normalised: ${p.tags.join(', ')} → ${fixed.join(', ')}`);
  p.tags = fixed.slice(0, 5);
  if (!p.tags.length) {
    p.tags = [...new Set((edit.tags ?? []).map(normTag).filter(Boolean))].slice(0, 5);
    if (p.tags.length) {
      changes.push(`Tags: ${p.tags.join(', ')}`);
      notion.Tags = p.tags;
    }
  }

  if (kind === 'excerpts') {
    fill('sourceTitle', edit.source_title?.trim(), 'Source title', 'Source title');
    fill('sourceAuthor', edit.source_author?.trim(), 'Source author', 'Source author');
    fill('sourceSite', edit.source_site?.trim(), 'Source site', 'Source site');
    if (!p.sourceAccess && edit.source_access && edit.source_access !== 'free') {
      if (edit.source_access === 'cc' && !edit.source_license) {
        notes.push('The article may carry a Creative Commons license, but none was named; treated as free.');
      } else {
        p.sourceAccess = edit.source_access;
        if (edit.source_license) p.sourceLicense = edit.source_license;
        changes.push(`Source access: ${edit.source_access}${edit.source_license ? ` (${edit.source_license})` : ''}`);
      }
    }
    const verdict = (edit.verdict ?? '').trim();
    if (verdict.length <= 140) fill('verdict', verdict, 'Verdict', 'Verdict');
  }

  let newBody = body;
  if (kind === 'posts' && !/^(\*\*)?TL;DR/.test(body.trim()) && edit.tldr?.trim()) {
    newBody = `**TL;DR:** ${edit.tldr.trim()}\n\n${body.trimStart()}`;
    changes.push(`TL;DR: ${edit.tldr.trim()}`);
  }
  const typos = applyTypos(newBody, edit.typos);
  newBody = typos.body;
  if (typos.applied.length) changes.push(`Typos: ${typos.applied.join('; ')}`);

  if (edit.title_suggestion?.trim() && edit.title_suggestion.trim() !== p.title) {
    notes.push(`Title suggestion: "${edit.title_suggestion.trim()}" (not applied; rename the Notion page and the file if you like it).`);
  }
  return { props: p, body: newBody, changes, notion, notes };
}
