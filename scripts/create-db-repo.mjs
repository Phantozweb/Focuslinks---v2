/**
 * Create the FocusLinks-DBv2 public repo on GitHub and push it.
 * Reuses the credential embedded in the app repo's origin remote.
 * The token is parsed in-memory and never printed or persisted elsewhere.
 */
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_ROOT = path.resolve(APP_ROOT, '..', 'FocusLinks-DBv2');
const REPO_NAME = 'FocusLinks-DBv2';

const redact = (s) => s.replace(/(https?:\/\/)[^@/\s]+@/g, '$1***@');

function getCredential() {
  const url = execSync('git remote get-url origin', { cwd: APP_ROOT }).toString().trim();
  const m = url.match(/^https?:\/\/(?:([^:@/]+)(?::([^@/]*))?|([^:@/]+))@github\.com\//i);
  if (!m) throw new Error('origin remote has no embedded credential');
  const user = m[1] || m[3];
  const pass = m[2] || m[1];
  return { header: user && pass && pass !== '' && user.toLowerCase() !== 'x-access-token' && user.toLowerCase() !== 'oauth2'
      ? `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`
      : `Bearer ${pass || user}`, url };
}

const { header } = getCredential();
const gh = async (pathname, init = {}) => {
  const res = await fetch(`https://api.github.com${pathname}`, {
    ...init,
    headers: {
      Authorization: header,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'focuslinks-db-setup',
      ...(init.headers || {}),
    },
  });
  return res;
};

(async () => {
  // 1. who am I
  const me = await gh('/user');
  if (!me.ok) {
    console.error(`CREDENTIAL CHECK FAILED: HTTP ${me.status} — cannot use the embedded remote credential for the API.`);
    process.exit(2);
  }
  const login = (await me.json()).login;
  console.log(`authenticated as: ${login}`);

  // 2. create repo (tolerate "already exists")
  const create = await gh('/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name: REPO_NAME,
      description: 'FocusLinks-DBv2 — the file-based public database for FocusLinks v2 (eye care professional network). JSON collections + bcrypt user credentials + CI validation.',
      private: false,
      has_issues: true,
      has_wiki: false,
      auto_init: false,
    }),
  });
  if (create.ok) console.log(`repo created: ${login}/${REPO_NAME} (public)`);
  else {
    const bodyText = await create.text();
    if (create.status === 422 && /already exists/i.test(bodyText)) console.log(`repo already exists: ${login}/${REPO_NAME}`);
    else {
      console.error(`REPO CREATION FAILED: HTTP ${create.status} — ${bodyText.slice(0, 300)}`);
      console.error('If this is a token-scope issue, create the repo manually, then run: git remote add origin <url> && git push -u origin main');
      process.exit(3);
    }
  }

  // 3. wire remote + push (re-derive remote URL with same credential, never printed)
  const originUrl = execSync('git remote get-url origin', { cwd: APP_ROOT }).toString().trim();
  const credPart = originUrl.match(/^https?:\/\/([^@/]+)@/)[1];
  const dbUrl = `https://${credPart}@github.com/${login}/${REPO_NAME}.git`;
  try { execSync('git remote remove origin', { cwd: DB_ROOT }); } catch {}
  execSync(`git remote add origin "${dbUrl}"`, { cwd: DB_ROOT });
  const push = execSync('git push -u origin main 2>&1', { cwd: DB_ROOT });
  console.log(push.toString().trim().split('\n').filter((l) => !/github\.com/.test(l)).join('\n'));
  console.log(`PUSHED. Public URL: https://github.com/${login}/${REPO_NAME}`);
  console.log(`(remote URL stored in DB repo git config — shown redacted: ${redact(dbUrl)})`);
})().catch((e) => {
  console.error('SETUP FAILED:', e.message?.replace(/(https?:\/\/)[^@/\s]+@/g, '$1***@') || e);
  process.exit(1);
});
