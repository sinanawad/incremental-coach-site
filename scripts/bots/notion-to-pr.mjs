#!/usr/bin/env node
// Opens one PR per Notion page with Status = Done (Posts and Excerpts databases), runs the automatic
// edit pass (ai-edit.mjs) and marks the PR ready; a PR the edit could not complete stays a draft.
// Runs in GitHub Actions (.github/workflows/notion-to-pr.yml) from a checkout of main.
//
// Env: NOTION_TOKEN; GH_TOKEN (publisher App installation token); GITHUB_REPOSITORY (owner/name);
//      ANTHROPIC_API_KEY (edit pass; without it PRs stay drafts for the daily editor).
//      DRY_RUN=1 prints what would happen and changes nothing.
// New posts only: a page whose file already exists on main goes to "Needs fix".
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { COLLECTIONS, firstLink, donePages, pageMarkdown, setStatus, previewUrl, readProps, cleanMarkdown, buildFile, stripSiteSuffix } from './notion.mjs';
import { excerptProblems } from '../../src/lib/excerpt-rules.mjs';
import { fetchArticle, requestEdit, applyEdit } from './ai-edit.mjs';

const REPO = process.env.GITHUB_REPOSITORY || 'sinanawad/incremental-coach-site';
const DRY = process.env.DRY_RUN === '1';
const today = new Date().toISOString().slice(0, 10);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitOk = (...args) => {
  try { git(...args); return true; } catch { return false; }
};

async function github(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GH_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'incremental-coach-bot',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`GitHub ${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

// Sinan ticks these before merging an excerpt (the build checks quote lengths; these it cannot check).
const EXCERPT_CHECKLIST = [
  'Before merging (the build already checks quote lengths, author, images and the source URL):',
  '- [ ] I comment on each quote (agree, disagree, compare, apply); no quote is there for its own sake.',
  '- [ ] Quotes are word for word; cuts are marked with […].',
  '- [ ] A reader would still need the original for the full argument.',
  '- [ ] The link goes to the original publisher, and I could read the article lawfully.',
  '- [ ] If the article is paywalled or its site forbids quoting: `source.access` is `paywalled`, or I dropped the quotes.',
];

function prBody(pageId, kind, props, warnings, missing, editError) {
  const what = kind === 'posts' ? 'post' : 'excerpt';
  const lines = [`<!-- notion-page: ${pageId} -->`, `New ${what} from Notion: **${props.title}**.`];
  if (editError) {
    lines.push('', `The automatic edit did not run (${editError}), so this stays a draft for the daily editor (bots/EDITOR.md).`);
  }
  if (missing.length) lines.push('', `Missing: ${missing.join(', ')}.`);
  if (warnings.length) lines.push('', 'Needs attention:', ...warnings.map((w) => `- ${w}`));
  if (kind === 'excerpts') lines.push('', ...EXCERPT_CHECKLIST);
  return lines.join('\n');
}

// Tags already used on the site, so the edit pass reuses them.
function existingTags() {
  const tags = new Set();
  for (const dir of ['src/content/posts', 'src/content/excerpts']) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
      const line = readFileSync(`${dir}/${f}`, 'utf8').match(/^tags:\s*\[(.*)\]/m)?.[1] ?? '';
      line.split(',').map((t) => t.trim()).filter(Boolean).forEach((t) => tags.add(t));
    }
  }
  return [...tags].sort();
}

// Automatic edit pass (scripts/bots/ai-edit.mjs). Returns null when it is off or fails; the PR then
// stays a draft and the daily Claude editor (bots/EDITOR.md) picks it up.
async function autoEdit(kind, props, body, article) {
  if (!process.env.ANTHROPIC_API_KEY) return { error: 'ANTHROPIC_API_KEY is not set' };
  try {
    const edit = await requestEdit({ kind, props, body, existingTags: existingTags(), article });
    return applyEdit(kind, props, body, edit);
  } catch (err) {
    console.error(`edit pass failed: ${err.message}`);
    return { error: err.message };
  }
}

function editComment(file, result, warnings) {
  const lines = [`**Title:** ${result.props.title}`];
  if (result.changes.length) lines.push('', 'Filled in or fixed automatically:', ...result.changes.map((c) => `- ${c}`));
  else lines.push('', 'Nothing needed filling in.');
  const notes = [...result.notes, ...warnings];
  if (notes.length) lines.push('', 'For you to check:', ...notes.map((n) => `- ${n}`));
  if (file.missing.length) lines.push('', `Still missing: ${file.missing.join(', ')}. Left as draft.`);
  lines.push('', 'Edited by Claude.');
  return lines.join('\n');
}

async function handle(kind, page) {
  const cfg = COLLECTIONS[kind];
  const props = readProps(page);
  if (props.pr) return console.log(`skip ${page.id}: already has a PR (${props.pr})`);
  if (!props.title) throw new Error('The page has no title: add one in Notion, then set Status to Done again.');

  const md = await pageMarkdown(page.id);
  const { body, warnings } = cleanMarkdown(md.markdown ?? '', { truncated: md.truncated });
  if (kind === 'excerpts' && !props.url) props.url = firstLink(body);
  if (kind === 'excerpts' && !props.url) {
    throw new Error('No article link: paste it at the top of the page (or in the URL column), then set Status to Done again.');
  }
  if (kind === 'excerpts') {
    // Before anything is committed: the repo is public, so an untrimmed clip must never reach a branch.
    const problems = excerptProblems(body, { url: props.url, access: props.sourceAccess });
    if (problems.length) {
      throw new Error(`Not published: ${problems.join('; ')}. Trim the quotes in Notion, then set Status to Done again.`);
    }
  }
  const article = kind === 'excerpts' ? await fetchArticle(props.url) : null;
  if (article) {
    const clean = stripSiteSuffix(props.title, [article.site, article.author, props.sourceSite, props.sourceAuthor]);
    if (clean !== props.title) {
      warnings.push(`Title: removed "${props.title.slice(clean.length).trim()}" (the site or author name copied from the page's tab title).`);
      props.title = clean;
    }
  }
  const raw = buildFile(kind, props, body, { today });
  if (!raw.slug) throw new Error('The title gives an empty file name: use letters or digits, then set Status to Done again.');
  const branch = `${cfg.branchPrefix}${raw.slug}`;
  const preview = previewUrl(kind, branch, raw.slug);

  if (gitOk('cat-file', '-e', `origin/main:${raw.path}`)) {
    throw new Error(`"${props.title}" is already on the site. Change the title, then set Status to Done again.`);
  }
  if (git('ls-remote', '--heads', 'origin', branch)) {
    // Branch exists from an earlier run: reconnect Notion to its open PR instead of pushing again.
    const [open] = await github(`/pulls?state=open&head=${REPO.split('/')[0]}:${encodeURIComponent(branch)}`);
    if (!open) throw new Error(`An earlier version of "${props.title}" was closed without merging. Change the title, then set Status to Done again.`);
    if (!DRY) await setStatus(page.id, 'In review', { pr: open.html_url, preview, error: '' });
    return console.log(`relinked ${page.id} -> ${open.html_url}`);
  }

  if (DRY) {
    console.log(`[dry run] ${branch}: ${raw.path}\n  missing: ${raw.missing.join(', ') || 'none'}\n  warnings: ${warnings.join(' | ') || 'none'}`);
    console.log(raw.content.split('\n').slice(0, 20).join('\n'));
    return;
  }

  // Commit 1: the page as written. Commit 2: the edit pass, so the PR shows exactly what it changed.
  git('switch', '--quiet', '-C', branch, 'origin/main');
  mkdirSync(dirname(raw.path), { recursive: true });
  writeFileSync(raw.path, raw.content);
  git('add', raw.path);
  git('commit', '--quiet', '-m', `Publish: ${raw.slug}`);

  const result = await autoEdit(kind, props, body, article);
  let file = raw;
  if (!result.error) {
    file = buildFile(kind, result.props, result.body, { today });
    writeFileSync(raw.path, file.content);
    if (gitOk('diff', '--quiet') === false) git('commit', '--quiet', '-am', `Edit: ${raw.slug}`);
  }
  git('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
  git('switch', '--quiet', '--detach', 'origin/main');

  const ready = !result.error && file.missing.length === 0;
  const pr = await github('/pulls', {
    method: 'POST',
    body: {
      title: `Publish: ${raw.slug}`, head: branch, base: 'main', draft: !ready,
      body: prBody(page.id, kind, props, result.error ? warnings : [], file.missing, result.error),
    },
  });
  if (!result.error) {
    await github(`/issues/${pr.number}/comments`, { method: 'POST', body: { body: editComment(file, result, warnings) } });
  }
  const status = { pr: pr.html_url, preview, error: '' };
  // Writing the filled-in fields back is a convenience: if Notion rejects one, still record the PR.
  await setStatus(page.id, 'In review', { ...status, fields: result.error ? undefined : result.notion })
    .catch((err) => { console.error(`Notion write-back failed: ${err.message}`); return setStatus(page.id, 'In review', status); });
  console.log(`opened ${pr.html_url}${ready ? '' : ' (draft)'}`);
}

let failures = 0;
git('fetch', '--quiet', 'origin', 'main');
for (const kind of Object.keys(COLLECTIONS)) {
  const pages = await donePages(COLLECTIONS[kind].dataSource);
  console.log(`${kind}: ${pages.length} page(s) marked Done`);
  for (const page of pages) {
    try {
      await handle(kind, page);
    } catch (err) {
      failures++;
      console.error(`page ${page.id}: ${err.message}`);
      gitOk('switch', '--quiet', '--detach', 'origin/main');
      if (!DRY) await setStatus(page.id, 'Needs fix', { error: err.message }).catch((e) => console.error(e.message));
    }
  }
}
// Pages moved to "Needs fix" are reported in Notion; the run itself only fails on an unexpected error count.
if (failures) console.log(`${failures} page(s) moved to Needs fix`);
