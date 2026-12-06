#!/usr/bin/env node
// Mints a GitHub App installation token for this repo only, with Contents and Pull requests write.
// The token expires after 1 hour. No dependencies: the JWT is signed with node:crypto.
//
// Env: APP_ID, and APP_PRIVATE_KEY (PEM text) or APP_PRIVATE_KEY_FILE (path to the .pem).
//      REPO (owner/name), default sinanawad/incremental-coach-site.
// Output: the token on stdout; with --json, {"token","botName","botEmail"} for git commits.
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const API = 'https://api.github.com';
const REPO = process.env.REPO || 'sinanawad/incremental-coach-site';

function fail(msg) {
  console.error(`app-token: ${msg}`);
  process.exit(1);
}

const appId = process.env.APP_ID;
const pem = process.env.APP_PRIVATE_KEY
  || (process.env.APP_PRIVATE_KEY_FILE && readFileSync(process.env.APP_PRIVATE_KEY_FILE, 'utf8'));
if (!appId || !pem) fail('set APP_ID and APP_PRIVATE_KEY or APP_PRIVATE_KEY_FILE');

const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
// iat 60s in the past allows for clock drift; GitHub accepts at most 10 minutes of validity.
const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({ iat: now - 60, exp: now + 540, iss: appId })}`;
const jwt = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(pem, 'base64url')}`;

async function gh(path, { method = 'GET', auth = `Bearer ${jwt}`, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: auth,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'incremental-coach-bot',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) fail(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

const [owner, name] = REPO.split('/');
const installation = await gh(`/repos/${owner}/${name}/installation`);
const { token } = await gh(`/app/installations/${installation.id}/access_tokens`, {
  method: 'POST',
  body: { repositories: [name], permissions: { contents: 'write', pull_requests: 'write' } },
});

if (process.argv.includes('--json')) {
  const app = await gh('/app');
  const botName = `${app.slug}[bot]`;
  const user = await gh(`/users/${encodeURIComponent(botName)}`, { auth: `Bearer ${token}` });
  console.log(JSON.stringify({ token, botName, botEmail: `${user.id}+${botName}@users.noreply.github.com` }));
} else {
  console.log(token);
}
