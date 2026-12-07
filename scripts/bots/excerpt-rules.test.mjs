// Run with: node --test scripts/bots/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteStats, excerptProblems, LIMITS } from '../../src/lib/excerpt-rules.mjs';

const w = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

test('quoteStats splits quotes from own words; links count their text, not the URL', () => {
  const s = quoteStats(`My note [here](https://example.com/a/b).\n\n> one two\n>\n> three\n\nMore note.\n\n> four`);
  assert.deepEqual(s.quoteWords, [3, 1]);
  assert.equal(s.totalQuoteWords, 4);
  assert.equal(s.ownWords, 5);
});

test('a short quote with longer notes passes', () => {
  assert.deepEqual(excerptProblems(`> ${w(40)}\n\n${w(60)}`, { url: 'https://example.com/a' }), []);
});

test('a summary and link without quotes passes', () => {
  assert.deepEqual(excerptProblems(w(30), { url: 'https://example.com/a' }), []);
});

test('quote limits', () => {
  const p = excerptProblems(`> ${w(120)}\n\n${w(150)}\n\n> ${w(100)}\n\n> ${w(90)}\n\n${w(200)}`, {});
  assert.ok(p.some((x) => x.startsWith('quote 1 has 120 words')));
  assert.ok(p.some((x) => x.startsWith('the quotes total 310 words')));
});

test('quotes longer than own words fail, with the fallback in the message', () => {
  const [p] = excerptProblems(`> ${w(50)}\n\n${w(10)}`, {});
  assert.match(p, /drop them and keep your summary and the link/);
});

test('paywalled: one quote, at most 50 words', () => {
  const p = excerptProblems(`> ${w(60)}\n\n> ${w(5)}\n\n${w(100)}`, { access: 'paywalled' });
  assert.equal(p.length, 2);
});

test('cc lifts quote limits but not own words vs quotes', () => {
  assert.deepEqual(excerptProblems(`> ${w(150)}\n\n${w(160)}`, { access: 'cc' }), []);
});

test('an untrimmed clip (unmarked text) fails on total length', () => {
  const [p] = excerptProblems(w(LIMITS.bodyWords + 1), {});
  assert.match(p, /looks like the whole article/);
});

test('images, archive links and http fail', () => {
  assert.equal(excerptProblems(`${w(5)}\n\n![x](a.png)`, {}).length, 1);
  assert.match(excerptProblems(w(5), { url: 'https://web.archive.org/web/1/x' })[0], /original publisher/);
  assert.match(excerptProblems(w(5), { url: 'http://example.com' })[0], /https/);
});
