# Publishing bots: setup

How a Notion page becomes a post:

1. Sinan writes in Notion: **incremental.coach › Writing › Posts** or **› Excerpts › Excerpts**.
   New pages start with Status **Writing** and are ignored.
2. Sinan sets Status to **Done**.
3. Every 2 hours, [`notion-to-pr.yml`](../.github/workflows/notion-to-pr.yml) opens one **draft PR** per Done page
   on branch `post/<slug>` or `excerpt/<slug>`, and sets the Notion page to **In review** (or **Needs fix** with an error).
   Cloudflare builds a preview for the branch.
4. Once a day, Hermes (on Sinan's machine) edits each draft PR following `AGENTS.md`, comments what it changed,
   and marks the PR ready for review.
5. Sinan reviews and merges. [`mark-published.yml`](../.github/workflows/mark-published.yml) sets the Notion page to **Published**.

Two GitHub Apps do the writing. Each can only reach this repo, with Contents and Pull requests write.
Neither can merge: the `main` ruleset needs Sinan's approval as code owner.

## One-time setup (Sinan)

### 1. Notion connection

1. notion.so/profile/integrations → **New integration** (internal), name `incremental-coach-bot`,
   capabilities **Read content** and **Update content** only. Copy the token.
2. On the **incremental.coach** page: **•••** → **Connections** → add `incremental-coach-bot`.

### 2. Publisher GitHub App

1. github.com/settings/apps/new
   - Name: `incremental-coach-publisher` (must be unique on GitHub; any name works)
   - Homepage URL: `https://incremental.coach`
   - Webhook: untick **Active**
   - Repository permissions: **Contents: Read and write**, **Pull requests: Read and write** (Metadata: Read is automatic). Nothing else.
   - Where can this GitHub App be installed: **Only on this account**
2. Create, note the **App ID**, then **Generate a private key** (downloads a `.pem`).
3. **Install App** → your account → **Only select repositories** → `incremental-coach-site`.

### 3. Repo secrets and variable

Repo → Settings → Secrets and variables → Actions:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `NOTION_TOKEN` | the Notion token from step 1 |
| Secret | `PUBLISHER_APP_PRIVATE_KEY` | the whole `.pem` file from step 2 |
| Variable | `PUBLISHER_APP_ID` | the App ID from step 2 |

Test: Actions → **Notion to PR** → **Run workflow** with **Dry run** ticked. The log lists what it would do.

### 4. Hermes GitHub App

Same as step 2, named e.g. `incremental-coach-hermes`. Keep its `.pem` on your machine only:

```sh
mkdir -p ~/.config/incremental-coach && mv ~/Downloads/incremental-coach-hermes.*.pem ~/.config/incremental-coach/hermes-app.pem
chmod 600 ~/.config/incremental-coach/hermes-app.pem
```

### 5. Protect `main`

Repo → Settings → Rules → Rulesets → **New branch ruleset**:

- Name `main`, Enforcement **Active**, Target **Include default branch**.
- Bypass list: **Repository admin**, mode **Always** (so you can still commit by hand). Do not add the Apps.
- Rules:
  - **Restrict deletions** and **Block force pushes** (on by default).
  - **Require a pull request before merging**: required approvals **1**, **Dismiss stale pull request approvals when new commits are pushed**,
    **Require review from Code Owners**, **Require approval of the most recent reviewable push**.
  - **Require status checks to pass**: add `build` and `content-paths` (they appear after the first PR has run the Checks workflow).

Also:

- Settings → Actions → General → Workflow permissions: **Read repository contents and packages permissions**.
- Settings → Advanced Security (or Code security): turn on **Secret Protection** / **Push protection**.

Why code owner review matters: an App with Pull requests write can approve another App's PR.
With code owner review required, only your approval counts.

### 6. Hermes

Needs `git`, `gh` and Node.js 22+ on the machine.

```sh
git clone https://github.com/sinanawad/incremental-coach-site.git ~/hermes/incremental-coach-site
cd ~/hermes/incremental-coach-site && npm ci
mkdir -p ~/.hermes/skills && cp -R bots/hermes/incremental-coach-editor ~/.hermes/skills/
hermes cron create "every 1d at 07:00" "Edit new incremental.coach draft PRs" \
  --skill incremental-coach-editor --workdir ~/hermes/incremental-coach-site --timezone Europe/Sofia
```

Hermes asks for `HERMES_APP_ID` and `HERMES_APP_KEY_FILE` (`~/.config/incremental-coach/hermes-app.pem`) the first time.
`--workdir` must be an absolute path: replace `~` with your home folder if Hermes refuses it.
Check the App identity works: `HERMES_APP_ID=… HERMES_APP_KEY_FILE=… bots/hermes/bot.sh gh pr list`.

### 7. Notion Web Clipper

Install it in your browser (Chrome or Safari) and on your phone (share menu). Clip articles into the **Excerpts** database.
