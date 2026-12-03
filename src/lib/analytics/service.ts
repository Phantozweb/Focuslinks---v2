/**
 * Analytics tracking service (Batch A implementation file).
 *
 * CONTRACT (do not change signatures — views/hooks already call these):
 *   trackProfileView(viewedProfileId, isSelf) — a profile was opened
 *   trackPostView(authorId)                   — a post by authorId was rendered/opened
 *   trackSearchAppearance(authorIds)          — authorIds surfaced in search/directory results
 *   trackEngagement(authorId)                 — like/comment/repost landed on authorId's post
 *
 * Hardening:
 *  - Events are queued (FIFO, persisted in localStorage `focuslinks-analytics-queue-v1`,
 *    in-memory write-through cache, rehydrated once per page load).
 *  - Self-actions NEVER count: explicit viewerId/isSelf, plus the persisted session
 *    id (`focuslinks-session-v1` → .id) as a guard when no viewerId was supplied.
 *  - Dedup: at most ONE queued event per (targetId, metric) per 10 minutes
 *    (in-memory timestamps, reset on page reload — acceptable). Duplicates are
 *    skipped silently.
 *  - Flush: batches of ≤50 events via dispatchAnalyticsEvents (writeBridge, the
 *    ingest tool validates batch size) — every 30 s, on visibilitychange/pagehide,
 *    and once immediately when the loop starts. On success only the events actually
 *    sent are removed; 'unconfigured' keeps the queue and backs off 5 minutes;
 *    'failed' keeps the queue for the next attempt. Queue cap 200 (drop oldest).
 *  - Every event: { id: <profileId>, day: todayUTC(), metric, delta: 1 }.
 */

import type { AnalyticsEvent, AnalyticsMetric } from './types';
import { todayUTC } from './types';
import { dispatchAnalyticsEvents } from '../db/writeBridge';
import { loadSession } from '../auth/session';

const QUEUE_KEY = 'focuslinks-analytics-queue-v1';
const MAX_QUEUE = 200;
/** The DB ingest tool validates 1–50 events per dispatch. */
const MAX_BATCH = 50;
/** At most one queued event per (targetId, metric) within this window. */
const DEDUP_WINDOW_MS = 10 * 60 * 1000;
/** After an 'unconfigured' bridge result, wait this long before retrying. */
const UNCONFIGURED_BACKOFF_MS = 5 * 60 * 1000;
/** Profile ids the DB ingest gate accepts — tools/ingest-analytics.js requires
 *  `doc-<8 hex>` (registered users). Kebab seed ids fail the whole CI batch
 *  (every event in that dispatch is lost), so they are never queued. */
const PROFILE_ID_RE = /^doc-[0-9a-f]{8}$/;

/* ------------------------------ queue store ------------------------------- */

// In-memory source of truth, hydrated once from localStorage and written
// through on every mutation so a reload always finds a consistent queue.
let queueCache: AnalyticsEvent[] | null = null;

const METRIC_VALUES: readonly AnalyticsMetric[] = [
  'profileViews',
  'postViews',
  'searchAppearances',
  'engagements',
];

function isEvent(value: unknown): value is AnalyticsEvent {
  if (!value || typeof value !== 'object') return false;
  const e = value as AnalyticsEvent;
  // Shape must match the ingest gate exactly (doc-<8hex> id, YYYY-MM-DD day,
  // known metric, integer delta 1–5): a malformed event fails the whole CI
  // batch, so corrupt localStorage entries are filtered out here (self-heal).
  return (
    typeof e.id === 'string' &&
    PROFILE_ID_RE.test(e.id) &&
    typeof e.day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(e.day) &&
    METRIC_VALUES.includes(e.metric) &&
    Number.isInteger(e.delta) &&
    e.delta >= 1 &&
    e.delta <= 5
  );
}

function loadQueue(): AnalyticsEvent[] {
  if (queueCache === null) {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      queueCache = Array.isArray(parsed) ? parsed.filter(isEvent) : [];
    } catch {
      queueCache = [];
    }
  }
  return queueCache;
}

function persistQueue(): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(loadQueue().slice(-MAX_QUEUE)));
  } catch {
    /* best effort */
  }
}

/** Append one event, enforcing the 200-event cap (drop oldest). */
function enqueue(event: AnalyticsEvent): void {
  const queue = loadQueue();
  queue.push(event);
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  persistQueue();
}

/* --------------------------- self-guard + dedup ---------------------------- */

/** Logged-in profile id from the persisted session (extra self-guard). */
function sessionUserId(): string | null {
  return loadSession()?.id ?? null;
}

const recentEnqueues = new Map<string, number>();

function dedupKey(targetId: string, metric: AnalyticsMetric): string {
  return `${metric}:${targetId}`;
}

/** True when an event for this (targetId, metric) was queued < 10 min ago. */
function seenRecently(targetId: string, metric: AnalyticsMetric): boolean {
  const last = recentEnqueues.get(dedupKey(targetId, metric));
  return last !== undefined && Date.now() - last < DEDUP_WINDOW_MS;
}

function markEnqueued(targetId: string, metric: AnalyticsMetric): void {
  if (recentEnqueues.size > 1024) {
    const cutoff = Date.now() - DEDUP_WINDOW_MS;
    for (const [key, at] of recentEnqueues) {
      if (at <= cutoff) recentEnqueues.delete(key);
    }
    // Burst inside the window: drop oldest (insertion order) so the map
    // stays bounded even when nothing has expired yet.
    while (recentEnqueues.size > 1024) {
      const oldest = recentEnqueues.keys().next().value;
      if (oldest === undefined) break;
      recentEnqueues.delete(oldest);
    }
  }
  recentEnqueues.set(dedupKey(targetId, metric), Date.now());
}

/**
 * Validate, self-guard, dedup and queue one signal. Events for the logged-in
 * user's own id (explicit viewerId, else the session id) and duplicates of a
 * recent (targetId, metric) signal are dropped silently.
 */
function queueEvent(targetId: string, metric: AnalyticsMetric, viewerId?: string): void {
  if (!PROFILE_ID_RE.test(targetId)) return;
  const viewer = viewerId ?? sessionUserId();
  if (viewer && viewer === targetId) return; // logged-in user's own id never counts
  if (seenRecently(targetId, metric)) return;
  markEnqueued(targetId, metric);
  enqueue({ id: targetId, day: todayUTC(), metric, delta: 1 });
}

/* ---------------------------- tracking API -------------------------------- */

export function trackProfileView(viewedProfileId: string, isSelf: boolean): void {
  if (isSelf) return; // self-views never count
  queueEvent(viewedProfileId, 'profileViews'); // session id guards as a fallback
}

export function trackPostView(authorId: string, viewerId?: string): void {
  queueEvent(authorId, 'postViews', viewerId);
}

export function trackSearchAppearance(authorIds: string[], viewerId?: string): void {
  for (const id of authorIds) {
    queueEvent(id, 'searchAppearances', viewerId);
  }
}

export function trackEngagement(authorId: string, viewerId?: string): void {
  queueEvent(authorId, 'engagements', viewerId);
}

/* ------------------------------- flushing --------------------------------- */

let lastUnconfiguredAt = 0;
let flushing = false;

/**
 * Flush the queue to the DB ingest workflow in batches of ≤50 events.
 * On success only the events actually sent are removed (anything enqueued
 * while the request was in flight is preserved). 'unconfigured' keeps the
 * queue and backs off for 5 minutes; 'failed' keeps the queue for the next
 * attempt. Never throws; re-entrant calls are ignored while a flush runs.
 */
/** Drop queued events whose day is older than yesterday — the ingest gate
 *  accepts today ±1 day only, so they would fail the whole CI batch. */
function purgeUnflushableDays(): void {
  const minDay = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const queue = loadQueue();
  const kept = queue.filter((e) => e.day >= minDay);
  if (kept.length !== queue.length) {
    queueCache = kept;
    persistQueue();
  }
}

export async function flushAnalytics(): Promise<void> {
  if (flushing) return;
  if (Date.now() - lastUnconfiguredAt < UNCONFIGURED_BACKOFF_MS) return;
  flushing = true;
  try {
    purgeUnflushableDays();
    let batch = loadQueue().slice(0, MAX_BATCH);
    while (batch.length > 0) {
      const result = await dispatchAnalyticsEvents(batch);
      if (result !== 'dispatched') {
        if (result === 'unconfigured') lastUnconfiguredAt = Date.now();
        break; // events stay queued for the next attempt
      }
      // Remove exactly the events that were sent (by identity in the
      // write-through queue) — concurrent enqueues are preserved.
      const queue = loadQueue();
      for (const event of batch) {
        const i = queue.indexOf(event);
        if (i !== -1) queue.splice(i, 1);
      }
      persistQueue();
      batch = loadQueue().slice(0, MAX_BATCH);
    }
  } finally {
    flushing = false;
  }
}

let flushLoopStarted = false;

/**
 * Long-lived flush loop — call once from App on login. Idempotent: the 30 s
 * interval, visibilitychange and pagehide flush hooks are registered once per
 * page; flushes immediately when the queue is non-empty.
 */
export function startAnalyticsFlushLoop(): void {
  if (flushLoopStarted) return;
  flushLoopStarted = true;
  window.setInterval(() => {
    void flushAnalytics();
  }, 30_000);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushAnalytics();
  });
  window.addEventListener('pagehide', () => {
    void flushAnalytics();
  });
  void flushAnalytics(); // flush anything persisted by a previous session
}

/** Test/inspection helper. */
export function pendingAnalyticsCount(): number {
  return loadQueue().length;
}
