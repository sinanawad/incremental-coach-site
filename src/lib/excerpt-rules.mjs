// Quote rules for excerpts. Shared by the site build (src/lib/checks.ts) and the publishing bot
// (scripts/bots/notion-to-pr.mjs), so a page fails the same way in Notion and on GitHub.
// The limits are our own conservative choices, not legal thresholds (no law sets a word count).
// Background: the "Excerpts: legal check and pre-publish checks" plan (Sinan approved 2026-12-07).

export const LIMITS = {
  quoteWords: 100, // one quote (one `>` blockquote)
  totalQuoteWords: 300, // all quotes in one excerpt
  paywalledQuoteWords: 50, // paywalled source: one quote only, at most this long
  bodyWords: 1000, // whole excerpt; catches an untrimmed Web Clipper page whose text is not marked as quotes
};

// Archives and paywall bypassers: link to the original publisher instead.
export const BLOCKED_HOSTS = ['archive.org', 'archive.ph', 'archive.today', 'archive.is', 'archive.li', 'archive.md', '12ft.io', 'removepaywall.com'];

const words = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, ' ') // HTML comments
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // links and images: count the text, not the URL
    .replace(/https?:\/\/\S+/g, ' ') // bare URLs
    .replace(/[#*_`>|~-]+/g, ' ') // Markdown punctuation
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Splits a Markdown body into quotes (each run of `>` lines; a blank line ends it) and the author's own text. */
export function quoteStats(body = '') {
  const quotes = [];
  const own = [];
  let current = null;
  for (const line of body.split('\n')) {
    if (/^\s*>/.test(line)) {
      current ??= [];
      current.push(line.replace(/^\s*>\s?/, ''));
    } else {
      if (current) quotes.push(current.join('\n'));
      current = null;
      own.push(line);
    }
  }
  if (current) quotes.push(current.join('\n'));
  const quoteWords = quotes.map(words);
  return {
    quoteWords,
    totalQuoteWords: quoteWords.reduce((a, b) => a + b, 0),
    ownWords: words(own.join('\n')),
  };
}

/**
 * Returns the problems with one excerpt; empty when it passes.
 * @param {string} body Markdown body
 * @param {{ url?: string, access?: 'free' | 'paywalled' | 'cc' }} source
 */
export function excerptProblems(body = '', source = {}) {
  const problems = [];
  const access = source.access ?? 'free';
  const s = quoteStats(body);
  const total = s.totalQuoteWords + s.ownWords;

  if (total > LIMITS.bodyWords) {
    problems.push(
      `the excerpt has ${total} words (limit ${LIMITS.bodyWords}). It looks like the whole article: keep only the passages you comment on, as quote blocks (">")`,
    );
  }
  if (access === 'paywalled') {
    if (s.quoteWords.length > 1) problems.push(`the source is paywalled: use one quote, not ${s.quoteWords.length}`);
    if (s.quoteWords.some((n) => n > LIMITS.paywalledQuoteWords)) {
      problems.push(`the source is paywalled: the quote must be at most ${LIMITS.paywalledQuoteWords} words`);
    }
  } else if (access !== 'cc') {
    s.quoteWords.forEach((n, i) => {
      if (n > LIMITS.quoteWords) problems.push(`quote ${i + 1} has ${n} words (limit ${LIMITS.quoteWords}): shorten it`);
    });
    if (s.totalQuoteWords > LIMITS.totalQuoteWords) {
      problems.push(`the quotes total ${s.totalQuoteWords} words (limit ${LIMITS.totalQuoteWords}): shorten or drop some`);
    }
  }
  if (s.totalQuoteWords > s.ownWords) {
    problems.push(
      `the quotes (${s.totalQuoteWords} words) are longer than your own notes and summary (${s.ownWords} words): shorten the quotes, or drop them and keep your summary and the link`,
    );
  }
  if (/!\[[^\]]*\]\([^)]*\)|<img\b/i.test(body)) {
    problems.push('excerpts may not contain images (an image from the source needs the owner\'s permission)');
  }
  if (source.url) {
    let host = '';
    try {
      host = new URL(source.url).hostname.toLowerCase();
    } catch {
      problems.push('the source URL is not a valid URL');
    }
    if (host && BLOCKED_HOSTS.some((b) => host === b || host.endsWith(`.${b}`))) {
      problems.push(`the source URL points to ${host}: link to the original publisher instead`);
    }
    if (source.url.startsWith('http:')) problems.push('the source URL must use https');
  }
  return problems;
}
