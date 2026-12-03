/**
 * Failed-login backoff per emailSha (`focuslinks-auth-throttle-v1`).
 *
 * After 3 consecutive failures the account (as keyed by the email hash —
 * never the raw email) must wait 30s; the wait doubles per subsequent
 * failure and caps at 10 minutes. A successful login resets the counter.
 */

const THROTTLE_KEY = 'focuslinks-auth-throttle-v1';

const THRESHOLD = 3;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 10 * 60_000;
/** Keep the persisted map bounded — entries without an active lock expire first. */
const MAX_ENTRIES = 500;

interface ThrottleEntry {
  failures: number;
  lockedUntil?: number;
}

type ThrottleMap = Record<string, ThrottleEntry>;

function readMap(): ThrottleMap {
  try {
    const raw = localStorage.getItem(THROTTLE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ThrottleMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: ThrottleMap): void {
  try {
    localStorage.setItem(THROTTLE_KEY, JSON.stringify(map));
  } catch {
    /* best effort — throttling still applies for this page session */
  }
}

function backoffForFailures(failures: number): number {
  if (failures < THRESHOLD) return 0;
  return Math.min(BASE_DELAY_MS * 2 ** (failures - THRESHOLD), MAX_DELAY_MS);
}

/** ms remaining until the next attempt is allowed (0 = allowed now). */
export function getBackoffMs(emailSha: string): number {
  const entry = readMap()[emailSha];
  if (!entry || !entry.lockedUntil) return 0;
  return Math.max(0, entry.lockedUntil - Date.now());
}

/** Record one failed attempt and arm the backoff lock when past the threshold. */
export function recordFailure(emailSha: string): void {
  const map = readMap();
  const entry = map[emailSha] ?? { failures: 0 };
  entry.failures += 1;
  const delay = backoffForFailures(entry.failures);
  if (delay > 0) {
    entry.lockedUntil = Date.now() + delay;
  }
  map[emailSha] = entry;
  pruneMap(map);
  writeMap(map);
}

/** Successful login — clear the failure history for this emailSha. */
export function resetFailures(emailSha: string): void {
  const map = readMap();
  if (map[emailSha]) {
    delete map[emailSha];
    writeMap(map);
  }
}

function pruneMap(map: ThrottleMap): void {
  const keys = Object.keys(map);
  if (keys.length <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const key of keys) {
    const entry = map[key];
    const locked = entry.lockedUntil !== undefined && entry.lockedUntil > now;
    if (!locked) delete map[key];
    if (Object.keys(map).length <= MAX_ENTRIES) break;
  }
}
