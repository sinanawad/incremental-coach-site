// Pre-publish checks on the BODY of posts (frontmatter rules live in src/content.config.ts).
// They run during `npm run build`; any failure stops the build, so the live site stays unchanged.
// Drafts (`draft: true`) are not checked, so work in progress can be committed.
import type { CollectionEntry } from 'astro:content';
import { excerptProblems } from './excerpt-rules.mjs';

// Preview builds report failures as warnings so the preview still renders (see src/content.config.ts).
const branch = process.env.WORKERS_CI_BRANCH;
const PREVIEW = Boolean(branch) && branch !== 'main';
function fail(failures: string[]) {
  const message = `Pre-publish checks failed:\n${failures.join('\n')}`;
  if (PREVIEW) console.warn(message);
  else throw new Error(message);
}

const TLDR = /^(\*\*)?TL;DR:?(\*\*)?:?\s/;
const AI_FOOTNOTE = /AI-edited and fact-checked/;

/** Returns a list of problems for one post; empty when the post passes. */
export function postProblems(entry: CollectionEntry<'posts'>): string[] {
  const problems: string[] = [];
  const lines = (entry.body ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  const first = lines[0] ?? '';
  const last = lines[lines.length - 1] ?? '';

  // Rule: the first paragraph is the TL;DR.
  if (!TLDR.test(first)) {
    problems.push('the first paragraph must start with "**TL;DR:**"');
  }

  // Rule: the AI footnote is present exactly when the post says it was AI-edited.
  const hasFootnote = AI_FOOTNOTE.test(last);
  if (entry.data.aiEdited && !hasFootnote) {
    problems.push('aiEdited is true, so the last line must be the footnote "*… AI-edited and fact-checked in <Month YYYY>.*"');
  }
  if (!entry.data.aiEdited && AI_FOOTNOTE.test(entry.body ?? '')) {
    problems.push('the post has an "AI-edited and fact-checked" footnote but aiEdited is not true');
  }
  return problems;
}

/** Throws one error naming every failing post, or returns the entries unchanged. */
export function checkPosts(entries: CollectionEntry<'posts'>[]) {
  const failures = entries
    .filter((e) => e.data.draft !== true)
    .flatMap((e) => postProblems(e).map((p) => `  - src/content/posts/${e.id}.md: ${p}`));
  if (failures.length) fail(failures);
  return entries;
}

/** Excerpts: quote limits, own words vs quotes, no images, original source URL (src/lib/excerpt-rules.mjs). */
export function checkExcerpts(entries: CollectionEntry<'excerpts'>[]) {
  const failures = entries
    .filter((e) => e.data.draft !== true)
    .flatMap((e) =>
      excerptProblems(e.body ?? '', e.data.source).map((p: string) => `  - src/content/excerpts/${e.id}.md: ${p}`),
    );
  if (failures.length) fail(failures);
  return entries;
}
