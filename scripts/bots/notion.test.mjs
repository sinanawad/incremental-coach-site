// Run with: node --test scripts/bots/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, cleanMarkdown, buildFile, readProps, previewUrl, firstLink, separateBlocks, stripSiteSuffix } from './notion.mjs';

test('slugify', () => {
  assert.equal(slugify('Working well with a new manager'), 'working-well-with-a-new-manager');
  assert.equal(slugify('  Café & crème: 2026!  '), 'cafe-and-creme-2026');
  assert.equal(slugify('???'), '');
});

test('cleanMarkdown removes Notion blank blocks and colours, flags Notion-only tags and images', () => {
  const md = 'Hello {color="blue"}\n<empty-block/>\n\n\n<callout>Note</callout>\n![a](https://x/y.png)';
  const { body, warnings } = cleanMarkdown(md, { truncated: true });
  assert.equal(body, 'Hello\n\n<callout>Note</callout>\n\n![a](https://x/y.png)\n');
  assert.equal(warnings.length, 3);
  assert.match(warnings[0], /<callout>/);
});

const page = {
  id: 'abc',
  properties: {
    Title: { type: 'title', title: [{ plain_text: 'Small steps' }] },
    Description: { type: 'rich_text', rich_text: [{ plain_text: 'A "quoted" line' }] },
    Category: { type: 'select', select: { name: 'coaching' } },
    Tags: { type: 'multi_select', multi_select: [{ name: 'growth' }] },
    Date: { type: 'date', date: null },
    URL: { type: 'url', url: 'https://example.com/a' },
    PR: { type: 'url', url: null },
  },
};

test('buildFile for a complete post', () => {
  const f = buildFile('posts', readProps(page), '**TL;DR:** Hi.\n', { today: '2026-12-06' });
  assert.equal(f.path, 'src/content/posts/small-steps.md');
  assert.deepEqual(f.missing, []);
  assert.equal(
    f.content,
    '---\ntitle: "Small steps"\ndescription: "A \\"quoted\\" line"\ndate: 2026-12-06\ncategory: coaching\ntags: [growth]\ndraft: false\n---\n\n**TL;DR:** Hi.\n',
  );
});

test('buildFile lists what the editor must add', () => {
  const props = { ...readProps(page), description: undefined, category: undefined, tags: [] };
  const f = buildFile('posts', props, 'No summary yet.\n', { today: '2026-12-06' });
  assert.deepEqual(f.missing, ['description', 'category', 'tags', 'TL;DR first paragraph']);
});

test('buildFile for an excerpt', () => {
  const f = buildFile('excerpts', readProps(page), 'Quote.\n', { today: '2026-12-06' });
  assert.equal(f.path, 'src/content/excerpts/small-steps.md');
  assert.match(f.content, /source:\n  title: ""\n  site: ""\n  url: "https:\/\/example.com\/a"\n/);
  assert.deepEqual(f.missing, ['source.title', 'source.author', 'source.site']);
});

test('previewUrl follows the Workers Builds branch alias', () => {
  assert.equal(previewUrl('posts', 'post/notion-test', 'notion-test'),
    'https://post-notion-test-incremental-coach.sinan-640.workers.dev/writing/notion-test/');
  assert.equal(previewUrl('excerpts', 'excerpt/a-b', 'a-b'),
    'https://excerpt-a-b-incremental-coach.sinan-640.workers.dev/excerpts/a-b/');
  assert.equal(previewUrl('posts', `post/${'x'.repeat(50)}`, 'x'), null);
});

test('firstLink finds the article link at the top of a clipped page', () => {
  assert.equal(firstLink('I loved this [article](https://example.com/a-b/), see.\n\n> q'), 'https://example.com/a-b/');
  assert.equal(firstLink('https://example.com/x.\nmore https://other.org'), 'https://example.com/x');
  assert.equal(firstLink('no link here'), undefined);
});

test('separateBlocks puts blank lines between Notion blocks but keeps lists and code together', () => {
  assert.equal(separateBlocks('Para one.\nPara two.\n> q1\n> q2'), 'Para one.\n\nPara two.\n\n> q1\n\n> q2');
  assert.equal(separateBlocks('- a\n- b\nText'), '- a\n- b\n\nText');
  assert.equal(separateBlocks('```\nx\ny\n```'), '```\nx\ny\n```');
});

test('readProps reads the PR link from a text column', () => {
  const page = { properties: {
    Title: { type: 'title', title: [{ plain_text: 'T' }] },
    PR: { type: 'rich_text', rich_text: [{ plain_text: 'https://github.com/o/r/pull/1' }] },
    Tags: { type: 'multi_select', multi_select: [] },
  } };
  assert.equal(readProps(page).pr, 'https://github.com/o/r/pull/1');
});

test('stripSiteSuffix drops a trailing site or author name only', () => {
  assert.equal(stripSiteSuffix('Better testing for better software · Jon Seager', ['Jon Seager']), 'Better testing for better software');
  assert.equal(stripSiteSuffix('Rules you should know | Predictable Designs', [undefined, 'predictable designs']), 'Rules you should know');
  assert.equal(stripSiteSuffix('Rust - a review', ['Jon Seager']), 'Rust - a review');
  assert.equal(stripSiteSuffix('Plain title', ['Jon Seager']), 'Plain title');
});
