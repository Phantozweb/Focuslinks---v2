/**
 * FocusLinks-DBv2 — Team D build script.
 *
 * Extracts the app's canonical datasets from TypeScript modules, normalizes
 * them (icons -> names, embedded author objects -> stable id refs), seeds the
 * `users/` collection with bcrypt credentials, and writes the complete
 * file-based database repo at ../FocusLinks-DBv2.
 *
 * Zero network access required. Run:  node scripts/build-focuslinks-db.mjs
 */
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_ROOT = path.resolve(APP_ROOT, '..', 'FocusLinks-DBv2');
const SCRIPTS = path.join(APP_ROOT, 'scripts');
const TMP_ENTRY = path.join(SCRIPTS, '.db-entry.__tmp.ts');
const TMP_OUT = path.join(SCRIPTS, '.db-entry.__tmp.mjs');
const EXTRACT_JSON = path.join(SCRIPTS, '.db-extract.json');

/** Demo seed password — documented loudly in the DB repo README. */
const DEMO_PASSWORD = 'FocusLinks#2026';
const BCRYPT_COST = 12;

/* ----------------------------- 1. extract ----------------------------- */

const ENTRY_SOURCE = `
import { CURRENT_USER, OTHER_DOCTORS, MOCK_POSTS, MOCK_STORIES, MOCK_GROUPS, MOCK_CIRCLE_THREADS, MOCK_CIRCLE_MESSAGES, MOCK_NOTIFICATIONS, MOCK_CLINICAL_EVENTS } from '../src/data/mockData';
import { MOCK_TOPIC_CATEGORIES, MOCK_TOPICS, MOCK_QUESTIONS } from '../src/data/mockQaData';
import { MOCK_LEADERBOARD } from '../src/data/mockLeaderboardData';
import { ACADEMY_CATEGORIES, ACADEMY_COURSES, LIBRARY_NOTES, LIBRARY_AUDIOBOOKS, WEBINARS, LAB_PROGRAMS, RESOURCE_COLLECTIONS, COMMUNITY_RESOURCES, COMMUNITY_STATS } from '../src/components/community/communityData';
import { ECOSYSTEM_ROLES, DIRECTORY_FILTERS, ECOSYSTEM_STATS } from '../src/data/ecosystem';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const data = {
  CURRENT_USER, OTHER_DOCTORS, MOCK_POSTS, MOCK_STORIES, MOCK_GROUPS,
  MOCK_CIRCLE_THREADS, MOCK_CIRCLE_MESSAGES, MOCK_NOTIFICATIONS, MOCK_CLINICAL_EVENTS,
  MOCK_TOPIC_CATEGORIES, MOCK_TOPICS, MOCK_QUESTIONS, MOCK_LEADERBOARD,
  ACADEMY_CATEGORIES, ACADEMY_COURSES, LIBRARY_NOTES, LIBRARY_AUDIOBOOKS,
  WEBINARS, LAB_PROGRAMS, RESOURCE_COLLECTIONS, COMMUNITY_RESOURCES, COMMUNITY_STATS,
  ECOSYSTEM_ROLES, DIRECTORY_FILTERS, ECOSYSTEM_STATS,
};

/** Serialize: lucide icon components -> displayName; drop undefined & $$ keys. */
function sanitize(v) {
  if (typeof v === 'function') return v.displayName || v.name || 'icon';
  if (v === undefined) return undefined;
  if (Array.isArray(v)) {
    const out = [];
    for (const item of v) { const n = sanitize(item); if (n !== undefined) out.push(n); }
    return out;
  }
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) {
      if (k.startsWith('$$')) continue;
      const n = sanitize(v[k]);
      if (n !== undefined) o[k] = n;
    }
    return o;
  }
  return v;
}

const outPath = pathJoin(fileURLToPath(new URL('./.db-extract.json', import.meta.url)));
function pathJoin(p) { return p; }
fs.writeFileSync(outPath, JSON.stringify(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, sanitize(v)]))));
console.log('EXTRACT_OK');
`;

/** Stub image imports to stable `media/<basename>` paths (DB-hosted media). */
const imageStub = {
  name: 'image-stub',
  setup(build) {
    build.onLoad({ filter: /\.(jpg|jpeg|png|svg|webp|gif)$/ }, (args) => ({
      contents: `export default "media/${path.basename(args.path)}";`,
      loader: 'js',
    }));
  },
};

async function extract() {
  fs.writeFileSync(TMP_ENTRY, ENTRY_SOURCE);
  await build({
    entryPoints: [TMP_ENTRY],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: TMP_OUT,
    plugins: [imageStub],
    logLevel: 'silent',
  });
  await import(TMP_OUT);
  const data = JSON.parse(fs.readFileSync(EXTRACT_JSON, 'utf-8'));
  return data;
}

/* --------------------------- 2. transforms ---------------------------- */

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const slugFileId = (id) => sha256(id).slice(0, 8);
const flIdFor = (id) => `FL-${1000 + (parseInt(sha256(id).slice(0, 8), 16) % 9000)}-OD`;

function writeJSON(dir, file, data, pretty = true) {
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, file);
  fs.writeFileSync(p, pretty ? JSON.stringify(data, null, 2) + '\n' : JSON.stringify(data));
  return p;
}

function resolveAuthorId(ref, nameToId) {
  if (!ref) return null;
  if (ref.id && nameToId.has(ref.name)) return nameToId.get(ref.name);
  if (ref.id && nameToId.has(ref.id)) return ref.id;
  if (ref.name && nameToId.has(ref.name)) return nameToId.get(ref.name);
  return ref.id ?? null;
}

async function main() {
  const D = await extract();
  const now = new Date().toISOString();
  const version = `v1.0.0-${now.slice(0, 13).replace(/[-:T]/g, '')}`;
  fs.rmSync(DB_ROOT, { recursive: true, force: true });
  fs.mkdirSync(DB_ROOT, { recursive: true });

  /* ---- directory members (full public profiles) ---- */
  const members = [D.CURRENT_USER, ...D.OTHER_DOCTORS];
  const nameToId = new Map(members.map((m) => [m.name, m.id]));
  for (const m of members) {
    if (!m.membershipId) m.membershipId = flIdFor(m.id);
    if (!m.profession) m.profession = 'optometrist';
  }
  writeJSON(`${DB_ROOT}/directory`, 'members.json', {
    schema: 'focuslinks.directory-members/1',
    updated: now,
    count: members.length,
    members,
  });

  /* ---- users (credentials ONLY live here) ---- */
  const index = {};
  for (const m of members) {
    const email = `${m.id}@focuslinks.dev`;
    const emailSha = sha256(email.trim().toLowerCase());
    const file = `usr_${slugFileId(m.id)}.json`;
    writeJSON(`${DB_ROOT}/users`, file, {
      schema: 'focuslinks.user/1',
      id: m.id,
      emailSha,
      membershipId: m.membershipId,
      displayName: m.name,
      roleId: m.profession,
      avatar: m.avatar ?? null,
      credential: {
        algo: 'bcrypt',
        cost: BCRYPT_COST,
        hash: bcrypt.hashSync(DEMO_PASSWORD, BCRYPT_COST),
        rotatedAt: now,
      },
      seed: true,
      createdAt: now,
    });
    index[emailSha] = { id: m.id, file };
  }
  writeJSON(`${DB_ROOT}/users`, 'index.json', index);
  const userCount = Object.keys(index).length;

  /* ---- posts (author object -> authorId) ---- */
  const posts = D.MOCK_POSTS.map((p) => {
    const { author, ...rest } = p;
    return { ...rest, authorId: resolveAuthorId(author, nameToId) };
  });
  const byAuthor = {};
  for (const p of posts) (byAuthor[p.authorId] ??= []).push(p.id);
  writeJSON(`${DB_ROOT}/posts`, 'items.json', { schema: 'focuslinks.posts/1', updated: now, count: posts.length, posts });
  writeJSON(`${DB_ROOT}/posts`, 'index.json', { schema: 'focuslinks.posts-index/1', all: posts.map((p) => p.id), byAuthor });

  /* ---- stories ---- */
  const stories = D.MOCK_STORIES.map((s) => {
    const { author, ...rest } = s;
    return { ...rest, authorId: resolveAuthorId(author, nameToId) };
  });
  writeJSON(`${DB_ROOT}/stories`, 'stories.json', { schema: 'focuslinks.stories/1', updated: now, count: stories.length, stories });

  /* ---- circles ---- */
  const threads = D.MOCK_CIRCLE_THREADS.map((t) => {
    const { author, ...rest } = t;
    return { ...rest, authorId: resolveAuthorId(author, nameToId) };
  });
  const messages = D.MOCK_CIRCLE_MESSAGES.map((m) => {
    const { author, ...rest } = m;
    return { ...rest, authorId: resolveAuthorId(author, nameToId) };
  });
  writeJSON(`${DB_ROOT}/circles`, 'circles.json', { schema: 'focuslinks.circles/1', updated: now, count: D.MOCK_GROUPS.length, circles: D.MOCK_GROUPS });
  writeJSON(`${DB_ROOT}/circles`, 'threads.json', { schema: 'focuslinks.circle-threads/1', updated: now, count: threads.length, threads });
  writeJSON(`${DB_ROOT}/circles`, 'messages.json', { schema: 'focuslinks.circle-messages/1', updated: now, count: messages.length, messages });

  /* ---- notifications & events ---- */
  writeJSON(`${DB_ROOT}/notifications`, 'notifications.json', { schema: 'focuslinks.notifications/1', updated: now, count: D.MOCK_NOTIFICATIONS.length, notifications: D.MOCK_NOTIFICATIONS });
  const events = D.MOCK_CLINICAL_EVENTS.map((e) => ({
    ...e,
    speakerId: e.speaker ? resolveAuthorId(e.speaker, nameToId) : null,
  }));
  writeJSON(`${DB_ROOT}/events`, 'events.json', { schema: 'focuslinks.events/1', updated: now, count: events.length, events });

  /* ---- consults ---- */
  const questions = D.MOCK_QUESTIONS.map((q) => {
    const { author, answers, ...rest } = q;
    const normAnswers = (answers ?? []).map((a) => {
      const { author: aAuthor, ...aRest } = a;
      return { ...aRest, authorId: resolveAuthorId(aAuthor, nameToId) };
    });
    return { ...rest, authorId: resolveAuthorId(author, nameToId), answers: normAnswers };
  });
  writeJSON(`${DB_ROOT}/consults`, 'topic-categories.json', { schema: 'focuslinks.topic-categories/1', count: D.MOCK_TOPIC_CATEGORIES.length, categories: D.MOCK_TOPIC_CATEGORIES });
  writeJSON(`${DB_ROOT}/consults`, 'topics.json', { schema: 'focuslinks.topics/1', updated: now, count: D.MOCK_TOPICS.length, topics: D.MOCK_TOPICS });
  writeJSON(`${DB_ROOT}/consults`, 'questions.json', { schema: 'focuslinks.questions/1', updated: now, count: questions.length, questions });

  /* ---- community wing ---- */
  const refId = (ref) => (ref && ref.name ? nameToId.get(ref.name) ?? null : null);
  const courses = D.ACADEMY_COURSES.map((c) => ({ ...c, instructorId: refId(c.instructor) }));
  writeJSON(`${DB_ROOT}/community`, 'courses.json', { schema: 'focuslinks.courses/1', updated: now, count: courses.length, courses, categories: D.ACADEMY_CATEGORIES });
  writeJSON(`${DB_ROOT}/community`, 'notes.json', { schema: 'focuslinks.library-notes/1', updated: now, count: D.LIBRARY_NOTES.length, notes: D.LIBRARY_NOTES.map((n) => ({ ...n, authorId: refId(n.author) })) });
  writeJSON(`${DB_ROOT}/community`, 'audiobooks.json', { schema: 'focuslinks.library-audiobooks/1', updated: now, count: D.LIBRARY_AUDIOBOOKS.length, audiobooks: D.LIBRARY_AUDIOBOOKS });
  const webinars = D.WEBINARS.map((w) => ({
    ...w,
    speakerIds: (w.speakers ?? []).map((s) => refId({ name: s.name })),
  }));
  writeJSON(`${DB_ROOT}/community`, 'webinars.json', { schema: 'focuslinks.webinars/1', updated: now, count: webinars.length, webinars });
  writeJSON(`${DB_ROOT}/community`, 'labs.json', { schema: 'focuslinks.labs/1', updated: now, count: D.LAB_PROGRAMS.length, labs: D.LAB_PROGRAMS.map((l) => ({ ...l, leadId: refId(l.lead) })) });
  writeJSON(`${DB_ROOT}/community`, 'resources.json', { schema: 'focuslinks.resources/1', updated: now, count: D.COMMUNITY_RESOURCES.length, resources: D.COMMUNITY_RESOURCES, collections: D.RESOURCE_COLLECTIONS });
  writeJSON(`${DB_ROOT}/community`, 'stats.json', { schema: 'focuslinks.community-stats/1', updated: now, stats: D.COMMUNITY_STATS });

  /* ---- taxonomy, leaderboard, podcast catalog ---- */
  writeJSON(`${DB_ROOT}/taxonomy`, 'ecosystem-roles.json', { schema: 'focuslinks.ecosystem-roles/1', count: D.ECOSYSTEM_ROLES.length, roles: D.ECOSYSTEM_ROLES });
  writeJSON(`${DB_ROOT}/taxonomy`, 'directory-filters.json', { schema: 'focuslinks.directory-filters/1', filters: D.DIRECTORY_FILTERS });
  writeJSON(`${DB_ROOT}/taxonomy`, 'ecosystem-stats.json', { schema: 'focuslinks.ecosystem-stats/1', stats: D.ECOSYSTEM_STATS });
  writeJSON(`${DB_ROOT}/leaderboard`, 'seed.json', { schema: 'focuslinks.leaderboard-seed/1', updated: now, count: D.MOCK_LEADERBOARD.length, entries: D.MOCK_LEADERBOARD });

  const catalogSrc = path.join(APP_ROOT, 'public', 'data', 'focuscast-catalog.json');
  if (fs.existsSync(catalogSrc)) {
    writeJSON(`${DB_ROOT}/community`, 'podcasts.json', JSON.parse(fs.readFileSync(catalogSrc, 'utf-8')));
  } else {
    console.warn('WARN: focuscast-catalog.json not found — community/podcasts.json skipped');
  }

  /* ---- media ---- */
  const mediaDir = `${DB_ROOT}/media`;
  fs.mkdirSync(mediaDir, { recursive: true });
  const assetsDir = path.join(APP_ROOT, 'src', 'assets');
  for (const f of fs.readdirSync(assetsDir)) {
    if (/\.(jpg|jpeg|png|svg|webp)$/i.test(f)) fs.copyFileSync(path.join(assetsDir, f), path.join(mediaDir, f));
  }

  /* ---- repo meta ---- */
  writeJSON(DB_ROOT, 'db.config.json', {
    name: 'FocusLinks-DBv2',
    description: 'File-based public database for FocusLinks v2 — the eye care professional network',
    storage: 'git',
    format: 'json',
    auth: { scheme: 'bcrypt', cost: BCRYPT_COST, emailKeying: 'sha256(lower(email))', credentialsPath: 'users/' },
    retrieval: { primary: 'raw.githubusercontent.com', mirror: 'bundled public/db via sync script' },
    version,
  });
  writeJSON(DB_ROOT, 'package.json', {
    name: 'focuslinks-dbv2',
    version: '1.0.0',
    private: false,
    type: 'module',
    description: 'FocusLinks-DBv2 — file-based database (data + validation tools)',
    scripts: { validate: 'node tools/validate.js', 'build-index': 'node tools/build-index.js' },
    devDependencies: { bcryptjs: '^3.0.2' },
  });
  fs.writeFileSync(path.join(DB_ROOT, '.gitignore'), 'node_modules/\n*.log\n.DS_Store\n');
  fs.writeFileSync(path.join(DB_ROOT, 'LICENSE'), `MIT License\n\nCopyright (c) ${new Date().getFullYear()} FocusLinks\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n`);

  /* ---- manifest ---- */
  const manifest = { name: 'FocusLinks-DBv2', version, generatedAt: now, collections: {}, usersIndex: 'users/index.json' };
  const recordCountFor = (p) => {
    const j = JSON.parse(fs.readFileSync(p, 'utf-8'));
    for (const k of ['members', 'posts', 'stories', 'circles', 'threads', 'messages', 'notifications', 'events', 'topics', 'categories', 'questions', 'courses', 'notes', 'audiobooks', 'webinars', 'labs', 'resources', 'roles', 'filters', 'entries']) if (Array.isArray(j[k])) return j[k].length;
    return null;
  };
  (function walk(dir, rel = '') {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, f.name);
      const r = path.posix.join(rel, f.name);
      if (f.isDirectory()) { walk(full, r); continue; }
      if (!f.name.endsWith('.json') || f.name === 'db.manifest.json' || f.name === 'package.json') continue;
      const buf = fs.readFileSync(full);
      manifest.collections[r] = { sha256: sha256(buf), bytes: buf.length, records: recordCountFor(full) };
    }
  })(DB_ROOT);
  writeJSON(DB_ROOT, 'db.manifest.json', manifest);

  console.log(`\n=== FocusLinks-DBv2 built at ${DB_ROOT} ===`);
  console.log(`version: ${version}`);
  console.log(`members: ${members.length} | users: ${userCount} | posts: ${posts.length} | questions: ${questions.length}`);
  console.log(`json files: ${Object.keys(manifest.collections).length}`);
}

try {
  await main();
} catch (e) {
  console.error('BUILD FAILED:', e);
  process.exit(1);
} finally {
  fs.rmSync(TMP_ENTRY, { force: true });
  fs.rmSync(TMP_OUT, { force: true });
  fs.rmSync(EXTRACT_JSON, { force: true });
}
