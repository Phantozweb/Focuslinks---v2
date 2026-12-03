/**
 * Per-user analytics — shared contract (Batch A).
 *
 * The DB stores DAILY AGGREGATE COUNTERS per user — never event-level data,
 * never who-viewed-whom. Files live at `analytics/usr_<sha256(id).slice(0,8)>.json`
 * in FocusLinks-DBv2 and are written ONLY through the CI ingest tool
 * (tools/ingest-analytics.js), which clamps deltas (1–5) and daily caps (≤500).
 * The app tracks lightweight signals client-side and flushes them as batches.
 */

import { sha256Hex } from '../auth/keys';

export type AnalyticsMetric = 'profileViews' | 'postViews' | 'searchAppearances' | 'engagements';

export interface AnalyticsDayBucket {
  profileViews: number;
  postViews: number;
  searchAppearances: number;
  engagements: number;
}

export interface UserAnalyticsRecord {
  schema: 'focuslinks.analytics/1';
  id: string;
  updatedAt: string;
  days: Record<string, AnalyticsDayBucket>;
  totals: Record<AnalyticsMetric, number>;
}

/** One queued tracking signal awaiting flush to the DB ingest workflow. */
export interface AnalyticsEvent {
  id: string;
  /** YYYY-MM-DD (UTC) — the ingest gate accepts today ±1 day only. */
  day: string;
  metric: AnalyticsMetric;
  delta: number;
}

/** Deterministic analytics file stem for a profile id. */
export function analyticsFileName(id: string): string {
  // sha256Hex is async — this helper returns the PATH PREFIX only; the service
  // resolves the hash. Kept here so every consumer agrees on the layout.
  return `analytics/usr_${id}.json`;
}

/** UTC day key (YYYY-MM-DD) the ingest gate accepts. */
export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Resolve the real collection path for a profile id (async — hashes the id). */
export async function analyticsCollectionPath(id: string): Promise<string> {
  const sha = await sha256Hex(id);
  return `analytics/usr_${sha.slice(0, 8)}.json`;
}
