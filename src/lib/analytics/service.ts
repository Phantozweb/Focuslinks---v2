/**
 * Analytics tracking service (Batch A implementation file).
 *
 * CONTRACT (do not change signatures — views/hooks already call these):
 *   trackProfileView(viewedProfileId, isSelf) — a profile was opened
 *   trackPostView(authorId)                   — a post by authorId was rendered/opened
 *   trackSearchAppearance(authorIds)          — authorIds surfaced in search/directory results
 *   trackEngagement(authorId)                 — like/comment/repost landed on authorId's post
 *
 * Implementation requirements:
 *  - Events are queued (FIFO, persisted in localStorage `focuslinks-analytics-queue-v1`).
 *  - Self-actions NEVER count (isSelf / own-authorId events are dropped).
 *  - Flush: batched POST via dispatchAnalyticsEvents (writeBridge) — debounce
 *    ~30 s and on visibilitychange/pagehide; keep failures in the queue
 *    (cap 200 events, drop oldest).
 *  - Every event: { id: <profileId>, day: todayUTC(), metric, delta: 1 }.
 */

import type { AnalyticsEvent, AnalyticsMetric } from './types';
import { todayUTC } from './types';
import { dispatchAnalyticsEvents } from '../db/writeBridge';

const QUEUE_KEY = 'focuslinks-analytics-queue-v1';
const MAX_QUEUE = 200;

function readQueue(): AnalyticsEvent[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? (JSON.parse(raw) as AnalyticsEvent[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(events: AnalyticsEvent[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(events.slice(-MAX_QUEUE)));
  } catch {
    /* best effort */
  }
}

function enqueue(event: AnalyticsEvent | null): void {
  if (!event) return;
  const queue = readQueue();
  queue.push(event);
  writeQueue(queue);
}

function makeEvent(id: string, metric: AnalyticsMetric): AnalyticsEvent | null {
  if (!/^doc-[0-9a-f]{8}$/.test(id)) return null;
  return { id, day: todayUTC(), metric, delta: 1 };
}

export function trackProfileView(viewedProfileId: string, isSelf: boolean): void {
  if (isSelf) return; // self-views never count
  enqueue(makeEvent(viewedProfileId, 'profileViews'));
}

export function trackPostView(authorId: string, viewerId?: string): void {
  if (viewerId && viewerId === authorId) return;
  enqueue(makeEvent(authorId, 'postViews'));
}

export function trackSearchAppearance(authorIds: string[], viewerId?: string): void {
  for (const id of authorIds) {
    if (viewerId && viewerId === id) continue;
    enqueue(makeEvent(id, 'searchAppearances'));
  }
}

export function trackEngagement(authorId: string, viewerId?: string): void {
  if (viewerId && viewerId === authorId) return;
  enqueue(makeEvent(authorId, 'engagements'));
}

let flushTimer: number | null = null;

/** Flush the queue to the DB ingest workflow (no-op when bridge unconfigured). */
export async function flushAnalytics(): Promise<void> {
  const queue = readQueue();
  if (queue.length === 0) return;
  const result = await dispatchAnalyticsEvents(queue);
  if (result === 'dispatched') writeQueue([]);
  // 'unconfigured' / 'failed' → events stay queued for the next attempt
}

/** Long-lived flush loop — call once from App on login. */
export function startAnalyticsFlushLoop(): void {
  if (flushTimer !== null) return;
  flushTimer = window.setInterval(() => {
    void flushAnalytics();
  }, 30_000);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushAnalytics();
  });
  window.addEventListener('pagehide', () => {
    void flushAnalytics();
  });
}

/** Test/inspection helper. */
export function pendingAnalyticsCount(): number {
  return readQueue().length;
}
