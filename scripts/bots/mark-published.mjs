#!/usr/bin/env node
// After a bot PR is merged, sets its Notion page to "Published".
// Reads the page id from the "<!-- notion-page: … -->" line the bot puts in the PR description.
// Env: NOTION_TOKEN, PR_BODY.
import { setStatus } from './notion.mjs';

const m = /<!-- notion-page: ([0-9a-f-]{32,36}) -->/.exec(process.env.PR_BODY ?? '');
if (!m) {
  console.log('No Notion page id in the PR description; nothing to do.');
} else {
  await setStatus(m[1], 'Published');
  console.log(`Notion page ${m[1]} set to Published`);
}
