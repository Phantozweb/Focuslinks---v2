/**
 * FocusLinks-DBv2 client configuration.
 *
 * The database lives in a public GitHub repo:
 *   https://github.com/Phantozweb/FocusLinks-DBv2
 * Collections are plain JSON files fetched at runtime; the app also bundles a
 * synced mirror under public/db/ so everything works offline and in dev.
 */

export const DB_OWNER = 'Phantozweb';
export const DB_REPO = 'FocusLinks-DBv2';
export const DB_BRANCH = 'main';

/**
 * Primary source — GitHub's raw CDN, via the official `refs/heads/<branch>`
 * URL form. This path variant is a distinct cache key from the legacy
 * `/<branch>/` form, which some CDN/proxy layers pin for their full TTL even
 * after a commit — the refs/heads form plus the per-version query bust in
 * client.ts guarantees freshly-committed collections are served immediately.
 */
export const DB_RAW_BASE = `https://raw.githubusercontent.com/${DB_OWNER}/${DB_REPO}/refs/heads/${DB_BRANCH}/`;

/** Legacy raw path — kept as a secondary remote fallback. */
export const DB_RAW_LEGACY_BASE = `https://raw.githubusercontent.com/${DB_OWNER}/${DB_REPO}/${DB_BRANCH}/`;

/** Bundled mirror (synced from the DB repo by scripts/sync-db-to-app.sh). */
const BASE = import.meta.env.BASE_URL || '/';
export const DB_MIRROR_BASE = `${BASE.endsWith('/') ? BASE : `${BASE}/`}db/`;

/** Remote manifest fetch budget before falling back to the bundled mirror. */
export const DB_MANIFEST_TIMEOUT_MS = 3000;

/* localStorage cache key prefix */
export const DB_CACHE_PREFIX = 'focuslinks-db-cache-v1:';

export interface DbManifestCollection {
  sha256: string;
  bytes: number;
  records: number | null;
}

export interface DbManifest {
  name: string;
  version: string;
  generatedAt: string;
  collections: Record<string, DbManifestCollection>;
  usersIndex: string;
}
