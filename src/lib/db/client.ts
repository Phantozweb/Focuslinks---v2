/**
 * FocusLinks-DBv2 client — fetch, cache and resolve the file-based database.
 *
 * Source order:
 *   1. remote manifest (raw.githubusercontent.com, short timeout)
 *      — if its version differs from cached data, collections re-fetch
 *   2. bundled mirror (public/db, synced from the DB repo)
 *   3. localStorage cache keyed by manifest version (warm visits: zero fetch)
 */
import {
  DB_RAW_BASE,
  DB_RAW_LEGACY_BASE,
  DB_MIRROR_BASE,
  DB_MANIFEST_TIMEOUT_MS,
  DB_CACHE_PREFIX,
  type DbManifest,
} from './config';

export type DbSource = 'remote' | 'mirror' | 'cache';

interface CacheEnvelope<T> {
  v: string;
  data: T;
}

let manifestPromise: Promise<{ manifest: DbManifest; source: DbSource }> | null = null;
const memoryCache = new Map<string, Promise<unknown>>();

/* ----------------------------- manifest ----------------------------- */

async function fetchFrom(url: string, timeoutMs?: number): Promise<unknown> {
  const controller = timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      signal: controller?.signal,
      cache: 'no-cache', // never serve the browser's own stale copy
    });
    if (!res.ok) throw new Error('Connection problem');
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Manifest: remote first (freshness) with bundled-mirror fallback.
 * `fresh: true` bypasses the per-session memo — used by the auth retry path
 * when a just-ingested user isn't found yet (the write bridge may have
 * committed seconds ago).
 */
export function getManifest(options: { fresh?: boolean } = {}): Promise<{ manifest: DbManifest; source: DbSource }> {
  if (options.fresh) manifestPromise = null;
  if (!manifestPromise) {
    manifestPromise = (async () => {
      try {
        // Per-load URL bust: the raw CDN keys on the full URL, so a fresh
        // query param guarantees the newest manifest (and with it the newest
        // collection versions) instead of a up-to-5-minute-old copy.
        const bust = `?load=${Date.now()}`;
        const manifest = (await fetchFrom(`${DB_RAW_BASE}db.manifest.json${bust}`, DB_MANIFEST_TIMEOUT_MS)) as DbManifest;
        if (!manifest || !manifest.version || !manifest.collections) throw new Error('malformed remote manifest');
        return { manifest, source: 'remote' as DbSource };
      } catch {
        const manifest = (await fetchFrom(`${DB_MIRROR_BASE}db.manifest.json`)) as DbManifest;
        return { manifest, source: 'mirror' as DbSource };
      }
    })();
    manifestPromise.catch(() => {
      manifestPromise = null; // allow retry after a failure
    });
  }
  return manifestPromise;
}

/* --------------------------- collections ---------------------------- */

function readCache<T>(key: string): CacheEnvelope<T> | null {
  try {
    const raw = localStorage.getItem(DB_CACHE_PREFIX + key);
    return raw ? (JSON.parse(raw) as CacheEnvelope<T>) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, version: string, data: T): void {
  try {
    localStorage.setItem(DB_CACHE_PREFIX + key, JSON.stringify({ v: version, data } satisfies CacheEnvelope<T>));
  } catch {
    /* storage full / private mode — cache is best-effort */
  }
}

/**
 * Fetch a collection file (path relative to the DB root, e.g.
 * 'directory/members.json'). Results are cached in memory keyed by manifest
 * version and in localStorage per manifest version — warm loads hit zero
 * network, and a version bump (new ingest commit) naturally re-resolves.
 */
export async function getCollection<T = unknown>(relPath: string): Promise<T> {
  const { manifest: current } = await getManifest();
  const memoKey = `${current.version}::${relPath}`;
  const memo = memoryCache.get(memoKey);
  if (memo) return memo as Promise<T>;

  const p = (async () => {
    const { manifest, source } = await getManifest();
    const cached = readCache<T>(relPath);
    if (cached && cached.v === manifest.version) return cached.data;

    // Cache-bust by manifest version: raw.githubusercontent sits behind a CDN
    // with a ~5-minute TTL — a just-ingested collection must not be served
    // stale for minutes. A new version produces a new URL, hence new content.
    const bust = `?v=${encodeURIComponent(manifest.version)}`;
    const bases = source === 'remote' ? [DB_RAW_BASE, DB_RAW_LEGACY_BASE, DB_MIRROR_BASE] : [DB_MIRROR_BASE];
    let lastError: unknown = null;
    for (const base of bases) {
      try {
        const data = (await fetchFrom(`${base}${relPath}${bust}`)) as T;
        writeCache(relPath, manifest.version, data);
        return data;
      } catch (e) {
        lastError = e;
      }
    }
    // stale cache is better than nothing
    if (cached) return cached.data;
    throw lastError instanceof Error ? lastError : new Error('Could not load this section right now.');
  })();
  memoryCache.set(memoKey, p);
  p.catch(() => memoryCache.delete(memoKey)); // allow retry after failure
  return p as Promise<T>;
}

/**
 * Drop in-memory copies of collections so the next read re-resolves against
 * the current manifest. Called after a dispatch is accepted (password reset,
 * profile update) so this session never verifies against its own stale
 * records. With no argument, clears every memoized collection.
 */
export function invalidateCollections(relPaths?: string[]): void {
  if (!relPaths) {
    memoryCache.clear();
    return;
  }
  for (const key of [...memoryCache.keys()]) {
    if (relPaths.some((p) => key.endsWith(`::${p}`))) memoryCache.delete(key);
  }
}

/* ------------------------------ users ------------------------------- */

export interface UsersIndexEntry {
  id: string;
  file: string;
}

export interface UserCredential {
  algo: 'bcrypt';
  cost: number;
  hash: string;
  rotatedAt: string;
}

export interface UserRecord {
  schema: string;
  id: string;
  emailSha: string;
  membershipId: string | null;
  displayName: string;
  roleId: string | null;
  avatar: string | null;
  credential: UserCredential;
  seed: boolean;
  createdAt: string;
}

export async function getUsersIndex(): Promise<Record<string, UsersIndexEntry>> {
  return getCollection<Record<string, UsersIndexEntry>>('users/index.json');
}

/** Resolve a user by the sha256 of their lowercased email. Never exposes the email. */
export async function getUserBySha(emailSha: string): Promise<UserRecord | null> {
  const index = await getUsersIndex();
  const entry = index[emailSha];
  if (!entry) return null;
  return getCollection<UserRecord>(`users/${entry.file}`);
}

/* ------------------------------ media ------------------------------- */

/**
 * Resolve a media reference. DB-hosted files ('media/…') resolve against the
 * bundled mirror; absolute URLs pass through untouched.
 */
export function resolveMedia(ref?: string | null): string | undefined {
  if (!ref) return undefined;
  if (ref.startsWith('media/')) return `${DB_MIRROR_BASE}${ref}`;
  return ref;
}

/* ----------------------------- maintenance --------------------------- */

/** Drop every DB cache entry (memory + localStorage). Used by dev tooling/tests. */
export function clearDbCache(): void {
  memoryCache.clear();
  manifestPromise = null;
  try {
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DB_CACHE_PREFIX)) doomed.push(k);
    }
    doomed.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
