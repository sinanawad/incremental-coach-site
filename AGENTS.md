# Instructions for agents publishing posts

You turn Sinan's writing (from Notion, LinkedIn, a doc or pasted text) into a post on incremental.coach.
Take as much work off Sinan as possible, **without rewriting the article**. The words and the argument stay Sinan's.

## What you do

1. **Format.** Convert to clean Markdown: `##` section headings, real lists, `**bold**` sparingly, links as `[text](url)`. Fix broken line breaks, stray characters and conversion artefacts. Fix obvious typos. Do not change meaning, tone, structure or length.
2. **Title.** Suggest one if the source has none or a weak one. Sentence case ("Working well with a new manager"). Meaningful, not click-bait, no listicle numbers ("9 ways to…").
3. **TL;DR.** Write the first paragraph as `**TL;DR:** …`, 2 to 4 sentences summarising the article's own points. Required: the build fails without it.
4. **Description.** One or two plain sentences, at most 200 characters, for lists and link previews.
5. **Category.** Exactly one: `soft-skills`, `coaching` or `technical`.
6. **Tags.** 1 to 5, lowercase words joined by hyphens (`remote-teams`). Prefer existing tags: run `grep -h "^tags:" src/content/posts/*.md`. Add a new tag only when none fits.
7. **2026 notes (only for older articles).** Check whether each main point still holds, using sources from the last two years. Add a note right after the point **only when a recent source proves or disproves it**, as `**In 2026: still actual.** …` or `**In 2026: <what changed>.** …`, with the source linked inline (publisher, month, year). No source, no note. General advice that doesn't test the point is not a note.
8. **Footnote.** Only if you actually edited the text with AI **and** fact-checked it: set `aiEdited: true` and end the post with
   ```
   ---

   *First published on <site> in <Month YYYY>. AI-edited and fact-checked in <Month YYYY>.*
   ```
   Drop the "First published…" sentence for posts that are new. If you did not fact-check, leave `aiEdited` out and add no footnote. The build fails if the two don't match.
9. **Show Sinan** the title, TL;DR, category, tags and any 2026 notes before publishing, and list anything you changed beyond formatting.

## File

`src/content/posts/<slug>.md`. The slug is the title in lowercase with hyphens; it becomes the URL `/writing/<slug>/`.

```yaml
---
title: "Working well with a new manager"
description: "A new manager can feel like starting over. Give the relationship a fair chance."
date: 2019-12-05        # original publication date
updated: 2026-12-06     # only when republishing an older article
category: soft-skills
tags: [management, career, trust]
aiEdited: true          # only with the footnote, see step 8
draft: false            # true = committed but not published
---

**TL;DR:** …
```

Run `npm run build` before committing. It checks the frontmatter, the TL;DR, the tag rules and the footnote, and names the file and rule that failed.

## Excerpts

`src/content/excerpts/<slug>.md`: passages from someone else's article with Sinan's notes. They are published under the quotation exception (EU, Bulgaria) and fair use (US), so the build (`src/lib/excerpt-rules.mjs`) enforces:

- `source.author` (or `"unknown"` if the article names none), `source.title`, `source.site`, and `source.url` pointing to the original publisher (no archives or paywall bypassers).
- Quotes are `>` blockquotes: at most 100 words each and 300 in total; for `source.access: paywalled`, one quote of at most 50 words. `source.access: cc` (with `source.license`) lifts the length limits.
- Sinan's own words (notes and summary) are at least as many as the quoted words. If not, shorten or drop quotes; an excerpt with only Sinan's summary and the link is fine.
- No images, and at most 1,000 words in total.

Do not shorten, reword or choose quotes yourself; report which limit failed.

Add `tldr:` to the frontmatter: 1 to 3 sentences (at most 400 characters) summarising Sinan's own notes, not the quotes. The home page shows it under the title.

## Publishing

- **Default: one PR per post.** Branch `post/<slug>` (excerpts: `excerpt/<slug>`), commit message `Publish: <slug>`, a short description of what the post is and what you changed. Sinan reviews and merges; merging deploys. No preview links and no links to agent sessions in the PR or commits. Give the preview link to Sinan directly instead.
- **From Notion:** the Notion-to-PR Action opens the PR, and its edit pass (`scripts/bots/ai-edit.mjs`, which reads this file) fills the empty fields, comments what it changed (step 9) and marks the PR ready. PRs it cannot complete stay drafts for the daily Claude editor. See `bots/SETUP.md` and `bots/EDITOR.md`.
- `main` is protected: only Sinan can merge, and a bot PR may only change files in `src/content/posts/` or `src/content/excerpts/`.

## Don't

- Rewrite, reorder or "improve" Sinan's argument or voice.
- Add facts, quotes or statistics without a source you have checked.
- Touch other posts, site code or styles.
