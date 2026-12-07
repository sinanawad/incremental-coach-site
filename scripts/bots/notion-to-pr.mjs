#!/usr/bin/env node
// Opens one draft PR per Notion page with Status = Done (Posts and Excerpts databases).
// Runs in GitHub Actions (.github/workflows/notion-to-pr.yml) from a checkout of main.
//
// Env: NOTION_TOKEN; GH_TOKEN (publisher App installation token); GITHUB_REPOSITORY (owner/name).
//      DRY_RUN=1 prints what would happen and changes nothing.
// New posts only: a page whose file already exists on main goes to "Needs fix".
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { COLLECTIONS, firstLink, donePages, pageMarkdown, setStatus, previewUrl, readProps, cleanMarkdown, buildFile } from './notion.mjs';
import { excerptProblems } from '../../src/lib/excerpt-rules.mjs';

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

function prBody(pageId, kind, props, warnings, missing) {
  const what = kind === 'posts' ? 'post' : 'excerpt';
  const lines = [
    `<!-- notion-page: ${pageId} -->`,
    `New ${what} from Notion: **${props.title}**.`,
    '',
    'Draft until the editor proofreads it and fills in what is missing (see AGENTS.md).',
  ];
  if (missing.length) lines.push('', `Missing: ${missing.join(', ')}.`);
  if (warnings.length) lines.push('', 'Needs attention:', ...warnings.map((w) => `- ${w}`));
  if (kind === 'excerpts') lines.push('', ...EXCERPT_CHECKLIST);
  return lines.join('\n');
}

async function handle(kind, page) {
  const cfg = COLLECTIONS[kind];
  const props = readProps(page);
  if (props.pr) return console.log(`skip ${page.id}: already has a PR (${props.pr})`);
  if (!props.title) throw new Error('The page has no title.');

  const md = await pageMarkdown(page.id);
  const { body, warnings } = cleanMarkdown(md.markdown ?? '', { truncated: md.truncated });
  if (kind === 'excerpts' && !props.url) props.url = firstLink(body);
  if (kind === 'excerpts' && !props.url) throw new Error('No article link: add it to the URL column or the top of the page.');
  if (kind === 'excerpts') {
    // Before anything is committed: the repo is public, so an untrimmed clip must never reach a branch.
    const problems = excerptProblems(body, { url: props.url, access: props.sourceAccess });
    if (problems.length) throw new Error(`Excerpt not committed: ${problems.join('; ')}.`);
  }
  const file = buildFile(kind, props, body, { today });
  if (!file.slug) throw new Error('The title gives an empty file name; use letters or digits.');
  const branch = `${cfg.branchPrefix}${file.slug}`;
  const preview = previewUrl(kind, branch, file.slug);

  if (gitOk('cat-file', '-e', `origin/main:${file.path}`)) {
    throw new Error(`${file.path} already exists on the site. Change the title, or edit the existing post in GitHub.`);
  }
  if (git('ls-remote', '--heads', 'origin', branch)) {
    // Branch exists from an earlier run: reconnect Notion to its open PR instead of pushing again.
    const [open] = await github(`/pulls?state=open&head=${REPO.split('/')[0]}:${encodeURIComponent(branch)}`);
    if (!open) throw new Error(`Branch ${branch} exists but has no open PR. Delete the branch or rename the page.`);
    if (!DRY) await setStatus(page.id, 'In review', { pr: open.html_url, preview, error: '' });
    return console.log(`relinked ${page.id} -> ${open.html_url}`);
  }

  if (DRY) {
    console.log(`[dry run] ${branch}: ${file.path}\n  missing: ${file.missing.join(', ') || 'none'}\n  warnings: ${warnings.join(' | ') || 'none'}`);
    console.log(file.content.split('\n').slice(0, 20).join('\n'));
    return;
  }

  git('switch', '--quiet', '-C', branch, 'origin/main');
  mkdirSync(dirname(file.path), { recursive: true });
  writeFileSync(file.path, file.content);
  git('add', file.path);
  git('commit', '--quiet', '-m', `Publish: ${file.slug}`);
  git('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
  git('switch', '--quiet', '--detach', 'origin/main');

  const pr = await github('/pulls', {
    method: 'POST',
    body: { title: `Publish: ${file.slug}`, head: branch, base: 'main', draft: true, body: prBody(page.id, kind, props, warnings, file.missing) },
  });
  await setStatus(page.id, 'In review', { pr: pr.html_url, preview, error: '' });
  console.log(`opened ${pr.html_url}`);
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
