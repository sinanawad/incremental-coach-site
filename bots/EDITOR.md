# Daily editing pass (Claude scheduled task)

The Notion-to-PR Action opens a PR per Notion page marked Done, on a branch `post/<slug>` or `excerpt/<slug>`,
and its edit pass (`scripts/bots/ai-edit.mjs`) usually edits it and marks it ready straight away. A PR stays a
**draft** only when that pass failed or could not fill everything. Once a day a Claude scheduled task in Sinan's
Claude project runs this procedure as a backup: it edits each remaining draft following `AGENTS.md` and marks it ready.

The task runs in a Claude cloud session, so its GitHub actions are made under Sinan's account (the session's
GitHub proxy does not allow acting as the GitHub App). The PRs themselves stay authored by the App, so Sinan can approve them.

## Hard rules

- Work only on open **draft** PRs whose branch starts with `post/` or `excerpt/` and whose author is the publishing App (`user.type` is `Bot`).
- Change only the one content file in the PR. Never touch other files, other PRs or `main`.
- Never merge, approve or close a PR. Sinan does that.
- Do not rewrite Sinan's argument or voice (AGENTS.md "Don't"). No facts, quotes or numbers without a checked source.
- The repo is public: no links to agent sessions, no private notes, no secrets in commits or comments.

## Procedure

GitHub's GraphQL API is not available in cloud sessions: use `gh api` REST calls, not `gh pr …`.

1. `git fetch origin --prune`, `git switch --detach origin/main`, `npm ci`.
2. List PRs to edit:
   `gh api "repos/sinanawad/incremental-coach-site/pulls?state=open&per_page=100" --jq '.[] | select(.draft and .user.type == "Bot" and (.head.ref | test("^(post|excerpt)/"))) | [.number, .head.ref, .title] | @tsv'`
   None: report "nothing to edit" and stop.
3. For each PR, one at a time:
   1. `git switch -C <branch> origin/<branch>`; the file is `git diff --name-only origin/main...HEAD`.
   2. Read the PR description: "Missing" and "Needs attention" list what the Action could not fill or convert.
   3. Edit the file following AGENTS.md steps 1 to 6 for posts:
      fix formatting and obvious typos; propose a sentence-case title if weak; first paragraph
      `**TL;DR:** …` (2 to 4 sentences, the article's own points); `description` (at most 200 characters);
      exactly one `category`; 1 to 5 `tags`, reusing existing ones (`grep -h "^tags:" src/content/*/*.md`).
      If you change the title, keep the file name and branch as they are (Sinan can rename).
      For excerpts: fill `source.title`, `source.site` and `source.author` from the article at `source.url`
      (`"unknown"` only if the page names no author); set `source.access: paywalled` if the article is behind a
      paywall, or `source.access: cc` plus `source.license` (e.g. `"CC BY 4.0"`) if it carries a Creative Commons
      license; keep quotes as `>` blockquotes and Sinan's commentary as normal text; add `category` and `tags`;
      add `verdict` (at most 140 characters) only if Sinan's commentary states one; add `tldr` (1 to 3
      sentences, at most 400 characters) summarising Sinan's own notes, never the quotes.
      Never shorten, reword or add quotes: if the quote limits fail the build (AGENTS.md "Excerpts"), leave the
      PR as draft and comment which limit failed; Sinan chooses what to quote.
      Leave `aiEdited` out and add no footnote: this pass does not fact-check (AGENTS.md step 8).
      Convert Notion-only tags listed under "Needs attention" to plain Markdown.
   4. `npm run build` must pass. If it fails on something you cannot fix without rewriting, leave the PR as
      draft, comment what is wrong, and go to the next PR.
   5. `git commit -am "Edit: <slug>"` and `git push origin HEAD:<branch>`.
   6. Comment: `gh api repos/sinanawad/incremental-coach-site/issues/<number>/comments -F body=@<file>` with, in this
      order: title, TL;DR, description, category, tags, and every change beyond formatting and typos.
      End with one line: `Edited by Claude.`
   7. Mark it ready: `gh api -X POST repos/sinanawad/incremental-coach-site/pulls/<number>/ccr/ready_for_review`
      (the cloud session's route for this GraphQL-only action; elsewhere use `gh pr ready <number>`).
4. `git switch --detach origin/main`. Final message: which PRs are ready for review (with links and their preview
   URLs from the Notion row's Preview column), and any left as draft and why.

## Pitfalls

- The `content-paths` check fails if you change any file outside `src/content/posts/` or `src/content/excerpts/`.
- Images: Notion image links expire. Do not keep them; note in the comment that Sinan must add images by hand.
