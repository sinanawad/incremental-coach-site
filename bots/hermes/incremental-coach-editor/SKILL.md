---
name: incremental-coach-editor
description: Edit new draft PRs on incremental.coach (proofread, TL;DR, title, description, category, tags) and mark them ready for Sinan's review.
version: 1.0.0
platforms: [macos, linux]
metadata:
  hermes:
    category: publishing
    tags: [github, blog, editing]
required_environment_variables:
  - name: HERMES_APP_ID
    prompt: App ID of the incremental-coach publisher GitHub App
    help: GitHub > Settings > Developer settings > GitHub Apps > the App > App ID
  - name: HERMES_APP_KEY_FILE
    prompt: Full path to Hermes's private key for that App (.pem)
    help: Keep it readable only by you (chmod 600). It never leaves this machine.
---

# incremental.coach editor

A GitHub Action turns each Notion page Sinan marks Done into a **draft PR** on a branch `post/<slug>`
or `excerpt/<slug>`, with one Markdown file. Your job is the editing pass on those PRs.
Run from the repository clone (the cron job's workdir). `AGENTS.md` in that clone is the editing standard.

## Hard rules

- Run every `gh` and `git` command that talks to GitHub through `bots/hermes/bot.sh` (for example
  `bots/hermes/bot.sh gh pr list`). It signs in as the publishing GitHub App with Hermes's own key. Never run plain `gh` or
  `git push`/`git fetch`: they would use Sinan's own account. If `bot.sh` fails, stop and report.
- Change only the one content file in the PR. Never touch other files, other PRs or `main`.
- Never merge, approve or close a PR. Sinan does that.
- Do not rewrite Sinan's argument or voice (AGENTS.md "Don't"). No facts, quotes or numbers without a checked source.
- The repo is public: no links to agent sessions, no private notes, no secrets in commits or comments.

## When to use

Daily cron job, or when Sinan asks to "edit the new posts".

## Procedure

1. Update the clone: `bots/hermes/bot.sh git fetch origin --prune` then `git switch --detach origin/main`.
   If `node_modules` is missing or `package-lock.json` changed, run `npm ci`.
2. List PRs to edit:
   `bots/hermes/bot.sh gh pr list --state open --draft --json number,headRefName,title`
   Keep only those whose `headRefName` starts with `post/` or `excerpt/`. None: report "nothing to edit" and stop.
3. For each PR, one at a time:
   1. `git switch -C <branch> origin/<branch>` and find the file: `git diff --name-only origin/main...HEAD`.
   2. Edit the file following AGENTS.md steps 1 to 6 for posts:
      fix formatting and obvious typos; propose a sentence-case title if weak; first paragraph
      `**TL;DR:** …` (2 to 4 sentences, the article's own points); `description` (at most 200 characters);
      exactly one `category`; 1 to 5 `tags`, reusing existing ones (`grep -h "^tags:" src/content/*/*.md`).
      If you change the title, keep the file name and branch as they are (Sinan can rename).
      For excerpts: fill `source.title`, `source.site` and `source.author` from the article at `source.url`
      (`"unknown"` only if the page names no author); set `source.access: paywalled` if the article is behind a
      paywall, or `source.access: cc` plus `source.license` (e.g. `"CC BY 4.0"`) if it carries a Creative Commons
      license; keep quotes as `>` blockquotes and Sinan's commentary as normal text; add `category` and `tags`;
      add `verdict` (at most 140 characters) only if Sinan's commentary states one.
      Never shorten, reword or add quotes: if the quote limits fail the build (see AGENTS.md "Excerpts"), leave the
      PR as draft and comment which limit failed; Sinan chooses what to quote.
      Leave `aiEdited` out and add no footnote: this pass does not fact-check (AGENTS.md step 8).
      Convert Notion-only tags listed under "Needs attention" in the PR description to plain Markdown.
   3. `npm run build` must pass. If it fails on something you cannot fix without rewriting, leave the PR as
      draft, comment what is wrong, and go to the next PR.
   4. Commit and push: `bots/hermes/bot.sh git commit -am "Edit: <slug>"` then
      `bots/hermes/bot.sh git push origin HEAD:<branch>`.
   5. Comment on the PR (`bots/hermes/bot.sh gh pr comment <number> --body-file <file>`) with, in this order:
      title, TL;DR, description, category, tags, and a list of every change beyond formatting and typos.
      End with one line: `Edited by Hermes.`
   6. Mark it ready: `bots/hermes/bot.sh gh pr ready <number>`.
4. `git switch --detach origin/main`. Report to Sinan: which PRs are ready for review, and any left as draft and why.

## Pitfalls

- A PR with a draft flag but no `post/`/`excerpt/` branch is not yours; skip it.
- The `content-paths` check fails if you change any file outside `src/content/posts/` or `src/content/excerpts/`.
- Images: Notion image links expire. Do not keep them; note in the comment that Sinan must add images by hand.

## Verification

- `npm run build` passed on your commit; the PR shows your commit, your comment, and is no longer a draft.
