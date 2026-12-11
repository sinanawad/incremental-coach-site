// Run with: node --test scripts/bots/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, applyTypos } from './ai-edit.mjs';

const edit = {
  title_suggestion: '', description: 'A short description.', category: 'technical', tags: ['Embedded Systems', 'hardware'],
  tldr: 'Point one. Point two.', source_title: 'Rules', source_author: 'Jane Doe', source_site: 'Example',
  source_access: 'free', source_license: '', verdict: '', typos: [], notes: [],
};

test('applyEdit fills only empty fields and adds the TL;DR to posts', () => {
  const props = { title: 'T', description: 'Mine.', category: undefined, tags: [] };
  const r = applyEdit('posts', props, 'Body text.\n', edit);
  assert.equal(r.props.description, 'Mine.');
  assert.equal(r.props.category, 'technical');
  assert.deepEqual(r.props.tags, ['embedded-systems', 'hardware']);
  assert.ok(r.body.startsWith('**TL;DR:** Point one. Point two.\n\nBody text.'));
  assert.deepEqual(r.notion, { Category: 'technical', Tags: ['embedded-systems', 'hardware'] });
});

test('applyEdit maps an invalid category and fills excerpt sources; TL;DR goes to frontmatter, not the body', () => {
  const props = { title: 'T', category: 'embedded', tags: ['hardware'], url: 'https://x.org/a' };
  const r = applyEdit('excerpts', props, 'Text.\n', edit);
  assert.equal(r.props.category, 'technical');
  assert.equal(r.props.sourceAuthor, 'Jane Doe');
  assert.equal(r.props.tldr, 'Point one. Point two.');
  assert.equal(r.notion.tldr, undefined);
  assert.equal(r.body, 'Text.\n');
  assert.match(r.changes[0], /embedded/);
});

test('applyTypos fixes small unique slips outside quotes only', () => {
  const body = 'A few of these of the rules.\n> Teh quote stays.\nTeh end.';
  const r = applyTypos(body, [
    { from: 'these of the rules', to: 'the rules' },
    { from: 'Teh quote', to: 'The quote' },
    { from: 'Teh end', to: 'The end' },
    { from: 'A few', to: 'Completely different words here' },
  ]);
  assert.equal(r.body, 'A few of the rules.\n> Teh quote stays.\nThe end.');
  assert.equal(r.applied.length, 2);
});
