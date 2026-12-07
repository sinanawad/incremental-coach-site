# Publishing bots: setup

How a Notion page becomes a post:

1. Sinan writes in Notion: **incremental.coach › Writing › Posts** or **› Excerpts › Excerpts**.
   New pages start with Status **Writing** and are ignored.
2. Sinan sets Status to **Done**.
3. Every 2 hours, [`notion-to-pr.yml`](../.github/workflows/notion-to-pr.yml) opens one PR per Done page
   on branch `post/<slug>` or `excerpt/<slug>`. In the same run, the edit pass
   ([`scripts/bots/ai-edit.mjs`](../scripts/bots/ai-edit.mjs), Claude API) fills what is empty (description, category,
   tags, TL;DR, excerpt source details), fixes obvious typos, comments what it changed and marks the PR ready.
   It writes the filled-in fields, the PR and the **Preview** link back to Notion and sets the page to **In review**.
   **Needs fix** (with the reason in **Error**) only when Sinan must act: no title, quotes over the legal limits, or a duplicate title.
   Cloudflare builds a preview for every branch, even an incomplete one (missing fields show as "(missing)").
4. Backup: once a day, a Claude scheduled task edits any PR still left as a draft (edit pass failed or Claude API
   not set up), following [`EDITOR.md`](EDITOR.md).
5. Sinan opens the Preview link, then approves and merges. [`mark-published.yml`](../.github/workflows/mark-published.yml) sets the Notion page to **Published**.

The Action writes as a GitHub App that can only reach this repo, with Contents and Pull requests write.
It cannot merge: the `main` ruleset needs Sinan's approval as code owner. The Claude task's edits are pushed
under Sinan's account (Claude cloud sessions cannot act as a GitHub App).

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
| Variable | `ANTHROPIC_FEDERATION_RULE_ID` | `fdrl_…` from step 3a |
| Variable | `ANTHROPIC_ORGANIZATION_ID` | organization ID from step 3a |
| Variable | `ANTHROPIC_SERVICE_ACCOUNT_ID` | `svac_…` from step 3a |
| Variable | `ANTHROPIC_WORKSPACE_ID` | `wrkspc_…` from step 3a |

The Claude IDs are identifiers, not secrets. Do **not** add an `ANTHROPIC_API_KEY` secret: it would override federation.

Test: Actions → **Notion to PR** → **Run workflow** with **Dry run** ticked. The log lists what it would do.

### 3a. Claude API access (workload identity federation, no API key)

[platform.claude.com/keys/workload-identity](https://platform.claude.com/keys/workload-identity) → **Connect workload** → **GitHub Actions**:

- Issuer: name `github-actions`, URL `https://token.actions.githubusercontent.com`, keys by discovery.
- Service account: name `incremental-coach-publisher`.
- Rule: name `incremental-coach-main`; subject prefix `repo:sinanawad/incremental-coach-site:ref:refs/heads/main`;
  audience `https://api.anthropic.com`; claim `repository_owner` = `sinanawad`; your workspace; scope `workspace:developer`.

Only workflow runs on `main` (the schedule and manual runs) match, so pull requests and forks can never get a token.
Failed exchanges show under the page's **History** tab.

### 4. Protect `main`

Repo → Settings → Rules → Rulesets → **New branch ruleset**:

- Name `main`, Enforcement **Active**, Target **Include default branch**.
- Bypass list: **Repository admin**, mode **Always** (so you can still commit by hand). Do not add the App.
- Rules:
  - **Restrict deletions** and **Block force pushes** (on by default).
  - **Require a pull request before merging**: required approvals **1**, **Dismiss stale pull request approvals when new commits are pushed**,
    **Require review from Code Owners**. Leave **Require approval of the most recent reviewable push** off: the Claude
    editor's pushes count as yours, so it would stop you approving.
  - **Require status checks to pass**: add `build` and `content-paths` (they appear after the first PR has run the Checks workflow).

Also:

- Settings → Actions → General → Workflow permissions: **Read repository contents and packages permissions**.
- Settings → Advanced Security (or Code security): turn on **Secret Protection** / **Push protection**.

Why code owner review matters: an App with Pull requests write can approve PRs it did not open.
With code owner review required, only your approval counts.

### 5. Daily Claude editor (backup)

A scheduled task in the Claude project runs [`EDITOR.md`](EDITOR.md) every day for PRs the edit pass left as drafts.
Nothing to install.

### 6. Notion Web Clipper

Install it in your browser (Chrome or Safari) and on your phone (share menu). Clip articles into the **Excerpts** database.
The clipper fills no columns; it puts the article link at the top of the page. If the **URL** column is empty, the bot uses the first link in the page.
